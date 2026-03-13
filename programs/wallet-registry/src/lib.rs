use anchor_lang::prelude::*;
use anchor_spl::token_interface::{
    self, Mint, TokenAccount, TokenInterface, TransferChecked,
};

declare_id!("4kAwaG8FAMKnhTqCHoVKRAwBdBfh7vsG54Z7CeaqagEc");

#[program]
pub mod wallet_registry {
    use super::*;

    pub fn initialize(ctx: Context<Initialize>, usdt_mint: Pubkey) -> Result<()> {
        let registry = &mut ctx.accounts.registry;
        registry.usdt_mint = usdt_mint;
        registry.owner = ctx.accounts.owner.key();
        registry.total_registrations = 0;
        registry.registrations = Vec::new();
        Ok(())
    }

    pub fn initialize_registry_usdt_account(
        _ctx: Context<InitializeRegistryUsdtAccount>,
    ) -> Result<()> {
        Ok(())
    }

    pub fn register_wallet(ctx: Context<RegisterWallet>) -> Result<()> {
        let registry = &mut ctx.accounts.registry;
        let wallet = ctx.accounts.wallet.key();

        require!(
            !registry.registrations.iter().any(|r| r.wallet == wallet),
            WalletRegistryError::AlreadyRegistered
        );

        require!(
            registry.registrations.len() < Registry::MAX_REGISTRATIONS,
            WalletRegistryError::MaxRegistrationsReached
        );

        // Transfer 10 USDT (6 decimals)
        let transfer_ctx = CpiContext::new(
            ctx.accounts.token_program.to_account_info(),
            TransferChecked {
                from: ctx.accounts.user_usdt_account.to_account_info(),
                to: ctx.accounts.registry_usdt_account.to_account_info(),
                mint: ctx.accounts.usdt_mint.to_account_info(),
                authority: ctx.accounts.wallet.to_account_info(),
            },
        );
        token_interface::transfer_checked(transfer_ctx, 10_000_000, 6)?;

        registry.registrations.push(WalletRegistration {
            wallet,
            registered_at: Clock::get()?.unix_timestamp,
            is_verified: true,
        });

        registry.total_registrations += 1;

        emit!(WalletRegistered {
            wallet,
            amount: 10_000_000,
            timestamp: Clock::get()?.unix_timestamp,
        });

        Ok(())
    }

    pub fn is_wallet_verified(ctx: Context<CheckWallet>) -> Result<bool> {
        let registry = &ctx.accounts.registry;
        let wallet = ctx.accounts.wallet.key();

        Ok(registry
            .registrations
            .iter()
            .find(|r| r.wallet == wallet)
            .map(|r| r.is_verified)
            .unwrap_or(false))
    }

    pub fn withdraw_usdt(ctx: Context<WithdrawUsdt>, amount: u64) -> Result<()> {
        let registry = &ctx.accounts.registry;

        require!(
            ctx.accounts.owner.key() == registry.owner,
            WalletRegistryError::Unauthorized
        );

        require!(
            ctx.accounts.registry_usdt_account.mint == registry.usdt_mint,
            WalletRegistryError::InvalidTokenAccount
        );

        require!(
            ctx.accounts.recipient_usdt_account.mint == registry.usdt_mint,
            WalletRegistryError::InvalidTokenAccount
        );

        let seeds = &[
            b"registry",
            registry.usdt_mint.as_ref(),
            &[ctx.bumps.registry_usdt_account],
        ];
        let signer = &[&seeds[..]];

        let transfer_ctx = CpiContext::new_with_signer(
            ctx.accounts.token_program.to_account_info(),
            TransferChecked {
                from: ctx.accounts.registry_usdt_account.to_account_info(),
                to: ctx.accounts.recipient_usdt_account.to_account_info(),
                mint: ctx.accounts.usdt_mint.to_account_info(),
                authority: ctx.accounts.registry_usdt_account.to_account_info(),
            },
            signer,
        );

        token_interface::transfer_checked(transfer_ctx, amount, 6)?;

        emit!(Withdrawn {
            owner: ctx.accounts.owner.key(),
            recipient: ctx.accounts.recipient_usdt_account.key(),
            amount,
            timestamp: Clock::get()?.unix_timestamp,
        });

        Ok(())
    }
}

#[derive(Accounts)]
pub struct Initialize<'info> {
    #[account(
        init,
        payer = owner,
        space = 8 + Registry::LEN
    )]
    pub registry: Account<'info, Registry>,

    #[account(mut)]
    pub owner: Signer<'info>,

    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct RegisterWallet<'info> {
    #[account(mut)]
    pub registry: Account<'info, Registry>,

    #[account(mut)]
    pub wallet: Signer<'info>,

    #[account(
        mut,
        constraint = user_usdt_account.owner == wallet.key() @ WalletRegistryError::InvalidTokenAccount,
        constraint = user_usdt_account.mint == registry.usdt_mint @ WalletRegistryError::InvalidTokenAccount
    )]
    pub user_usdt_account: InterfaceAccount<'info, TokenAccount>,

    #[account(
        mut,
        seeds = [b"registry", registry.usdt_mint.as_ref()],
        bump,
        constraint = registry_usdt_account.mint == registry.usdt_mint @ WalletRegistryError::InvalidTokenAccount
    )]
    pub registry_usdt_account: InterfaceAccount<'info, TokenAccount>,

    #[account(
        constraint = usdt_mint.key() == registry.usdt_mint @ WalletRegistryError::InvalidTokenAccount
    )]
    pub usdt_mint: InterfaceAccount<'info, Mint>,
    pub token_program: Interface<'info, TokenInterface>,
}

#[derive(Accounts)]
pub struct CheckWallet<'info> {
    pub registry: Account<'info, Registry>,
    /// CHECK: used only for lookup
    pub wallet: UncheckedAccount<'info>,
}

#[derive(Accounts)]
pub struct WithdrawUsdt<'info> {
    #[account(mut)]
    pub registry: Account<'info, Registry>,

    #[account(mut)]
    pub owner: Signer<'info>,

    #[account(
        mut,
        seeds = [b"registry", registry.usdt_mint.as_ref()],
        bump,
        constraint = registry_usdt_account.mint == registry.usdt_mint @ WalletRegistryError::InvalidTokenAccount
    )]
    pub registry_usdt_account: InterfaceAccount<'info, TokenAccount>,

    #[account(mut)]
    pub recipient_usdt_account: InterfaceAccount<'info, TokenAccount>,

    #[account(
        constraint = usdt_mint.key() == registry.usdt_mint @ WalletRegistryError::InvalidTokenAccount
    )]
    pub usdt_mint: InterfaceAccount<'info, Mint>,
    pub token_program: Interface<'info, TokenInterface>,
}

#[derive(Accounts)]
pub struct InitializeRegistryUsdtAccount<'info> {
    pub registry: Account<'info, Registry>,

    #[account(
        mut,
        address = registry.owner @ WalletRegistryError::Unauthorized
    )]
    pub owner: Signer<'info>,

    #[account(
        mut,
        constraint = usdt_mint.key() == registry.usdt_mint @ WalletRegistryError::InvalidTokenAccount
    )]
    pub usdt_mint: InterfaceAccount<'info, Mint>,

    #[account(
        init,
        payer = owner,
        seeds = [b"registry", registry.usdt_mint.as_ref()],
        bump,
        token::mint = usdt_mint,
        token::authority = registry_usdt_account,
        token::token_program = token_program
    )]
    pub registry_usdt_account: InterfaceAccount<'info, TokenAccount>,

    pub token_program: Interface<'info, TokenInterface>,
    pub system_program: Program<'info, System>,
}

#[account]
pub struct Registry {
    pub usdt_mint: Pubkey,
    pub owner: Pubkey,
    pub total_registrations: u64,
    pub registrations: Vec<WalletRegistration>,
}

impl Registry {
    // Reduced to stay under ~10KB limit
    pub const MAX_REGISTRATIONS: usize = 200;

    // size calculation
    pub const LEN: usize =
        32 + // usdt mint
        32 + // owner
        8 +  // total registrations
        4 +  // vec length
        (32 + 8 + 1) * Self::MAX_REGISTRATIONS;
}

#[derive(Clone, AnchorSerialize, AnchorDeserialize)]
pub struct WalletRegistration {
    pub wallet: Pubkey,
    pub registered_at: i64,
    pub is_verified: bool,
}

#[event]
pub struct WalletRegistered {
    pub wallet: Pubkey,
    pub amount: u64,
    pub timestamp: i64,
}

#[event]
pub struct Withdrawn {
    pub owner: Pubkey,
    pub recipient: Pubkey,
    pub amount: u64,
    pub timestamp: i64,
}

#[error_code]
pub enum WalletRegistryError {
    #[msg("Wallet already registered")]
    AlreadyRegistered,
    #[msg("Unauthorized: Only the owner can perform this action")]
    Unauthorized,
    #[msg("Invalid token account")]
    InvalidTokenAccount,
    #[msg("Maximum registrations reached")]
    MaxRegistrationsReached,
}