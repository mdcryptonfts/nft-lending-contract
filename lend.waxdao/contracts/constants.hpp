#pragma once

// Numeric Limits
static constexpr int64_t MAX_ASSET_AMOUNT = std::numeric_limits<int64_t>::max();

// Contract names
static constexpr eosio::name ATOMICASSETS_CONTRACT  = "atomicassets"_n;
static constexpr eosio::name BACKER_CONTRACT        = "waxdaobacker"_n;
static constexpr eosio::name FUSION_CONTRACT        = "dapp.fusion"_n;
static constexpr eosio::name LSWAX_CONTRACT         = "token.fusion"_n;
static constexpr eosio::name WAX_CONTRACT           = "eosio.token"_n;

// Symbols
static constexpr eosio::symbol LSWAX_SYMBOL     = eosio::symbol("LSWAX", 8);
static constexpr eosio::symbol WAX_SYMBOL       = eosio::symbol("WAX", 8);

// Assets
static const eosio::asset ZERO_LSWAX    = eosio::asset(0, LSWAX_SYMBOL);
static const eosio::asset ZERO_WAX      = eosio::asset(0, WAX_SYMBOL);

// Enums
static const enum OFFER_STATUSES { OFFER_CREATED, OFFER_FUNDED, OFFER_ACCEPTED, OFFER_REJECTED, OFFER_CANCELLED };
static const enum STATUSES { AWAITING_DEPOSIT, DEPOSIT_MADE, BORROWED, LIQUIDATED };

// Other
static const vector<eosio::name>    ADMIN_WALLETS   = { "mikedcrypto5"_n, "waxdao"_n, "guild.waxdao"_n };
static constexpr uint64_t           SECONDS_PER_DAY = 24 * 3600;
static constexpr eosio::name        TREASURY_WALLET = "fees.waxdao"_n;

// Errors
static const char* ERR_LISTING_NOT_FOUND    = "this listing does not exist";
static const char* ERR_NO_CHANGE            = "this action would result in no change";
static const char* ERR_NOT_AN_ADMIN         = "only an admin wallet can call this action";

// Scaling factors
const uint128_t TWO_POW_64                      = uint128_t(1) << 64;
static constexpr uint128_t SCALE_FACTOR_1E6     = 1000000;
static constexpr uint128_t SCALE_FACTOR_1E8     = 100000000;
static constexpr uint128_t SCALE_FACTOR_1E16    = 10000000000000000;
static constexpr uint128_t SCALE_FACTOR_1E18    = SCALE_FACTOR_1E16 * 100;