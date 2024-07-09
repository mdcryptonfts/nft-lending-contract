#pragma once

// @file
// @author Mike D Crypto, https://waxdao.io
// @version 1.0
//
// @section LICENSE
//
// You may use/modify this contract as long as you give credit to the original contract creator.
// This is especially true if you are currently (or planning on becoming) a block producer.
// We've open sourced this code in good faith to try and help push the ecosystem forward,
// and promote an open-source ethos on WAX. Please be fair and at least acknowledge that 
// you used our contract if you are going to release your own version.
// Collabs are preferred over forks, joining forces is always more powerful than competing.
// If you would like to collaborate or need advice to create a friendly fork, 
// reach out to @MikeD_Crypto on Telegram.
// Perform your own audits, we are not liable for any bugs or loss of funds as a result
// of cloning our contract.
//
// Copyright WaxDAO 2024
// 
// @section DESCRIPTION
//
// This contract allows peer to peer NFT lending/borrowing
// on Antelope chains, such as WAX and EOS.
//
// Full documentation can be found at the following URL:
// TODO: make docs public and put URL here



#define CONTRACT_NAME "lending"
#define WIDE_INTEGER_HAS_LIMB_TYPE_UINT64   // Credit to Alcor Exchange and Christopher Kormanyos
#define mix64to128(a, b) (uint128_t(a) << 64 | uint128_t(b))   // Credit to Block Chain Spock

#include <eosio/eosio.hpp>
#include <eosio/asset.hpp>
#include <eosio/system.hpp>
#include <eosio/symbol.hpp>
#include <eosio/action.hpp>
#include <eosio/singleton.hpp>
#include <eosio/transaction.hpp>
#include <cmath>
#include <limits>
#include <map>
#include <atomic.hpp>
#include <uintwide_t.hpp>
#include <fusion.hpp>
#include <utils.hpp>
#include <safecast.hpp>
#include <waxdaobacker.hpp>
#include "global.hpp"
#include "structs.hpp"
#include "constants.hpp"

using namespace eosio;


CONTRACT lending : public contract {
    public:
        using contract::contract;
        lending(name receiver, name code, datastream<const char *> ds):
        contract(receiver, code, ds),
        global_s(receiver, receiver.value),
        fusion_state_s(FUSION_CONTRACT, FUSION_CONTRACT.value)
        {}

        // Main Actions
        ACTION acceptoffer(const uint64_t& listing_id, const name& borrower, const asset& price, const uint64_t& interest_rate_1e6);
        ACTION addadmin(const name& admin_to_add);
        ACTION canceloffer(const uint64_t& listing_id, const name& borrower);
        ACTION claimfees(const name& lender, const vector<uint64_t>& listing_ids);
        ACTION eraseloan(const uint64_t& listing_id);
        ACTION foreclose(const uint64_t& listing_id);
        ACTION init();
        ACTION liquidate(const name& liquidator, const uint64_t& listing_id);

        ACTION makeoffer(   const name&             borrower,
                            const uint64_t&         listing_id, 
                            const uint64_t&         interest_rate_1e6,
                            const asset&            price
                            );

        ACTION newlisting(  const name&                 creator, 
                            const uint64_t&             interest_rate_1e6,
                            const asset&                listing_price,
                            const vector<uint64_t>&     assets_to_assert,
                            const bool&                 is_whitelisted,
                            const vector<name>&         whitelisted_wallets
                            );

        ACTION registeruser(const name& user);
        ACTION rejectoffer(const uint64_t& listing_id, const name& borrower);
        ACTION setwhitelist(const uint64_t& listing_id, const bool& is_whitelisted, const vector<name>& whitelisted_wallets);
        ACTION withdraw(const name& user);

        // Log Actions
        ACTION logbalances(const vector<balances>& bals);
        ACTION loglistings(const vector<listings>& loans);
        ACTION lognewloan(const listings& loan, const vector<logged_nft>& nfts);
        ACTION logoffer(const uint64_t& listing_id, const offers& offer);

        // Notifications
        [[eosio::on_notify("atomicassets::transfer")]] void receive_nft_transfer(name owner, name receiver, vector<uint64_t>& ids, std::string memo);
        [[eosio::on_notify("*::transfer")]] void receive_token_transfer(name from, name to, eosio::asset quantity, std::string memo);

    private:

        // Singletons
        fusion::global_singleton fusion_state_s;
        global_singleton global_s;

        // Tables
        balances_table              balances_t  = balances_table( _self, _self.value );
        listings_table              listings_t  = listings_table( _self, _self.value );
        waxdaobacker::nfts_table    backed_t    = waxdaobacker::nfts_table( BACKER_CONTRACT, BACKER_CONTRACT.value );

        // Functions
        inline eosio::permission_level active_perm();
        void add_to_treasury(const int64_t& amount, global& g);
        int64_t calculate_asset_share(const int64_t& quantity, const uint64_t& percentage);
        uint128_t calculate_interest_rate(const asset& price, const uint64_t& rate_1e6);
        int64_t calculate_lswax_output(const int64_t& quantity, fusion::global& g);
        int64_t calculate_wax_output(const int64_t& quantity, fusion::global& g);
        inline uint64_t days_to_seconds(const uint64_t& days);
        void erase_offer(const uint64_t& listing_id, const name& borrower);
        balances get_balance(const name& owner);
        listings get_listing(const uint64_t& listing_id);
        offers get_offer(const uint64_t& listing_id, const name& borrower);
        bool has_duplicates(vector<uint64_t> asset_ids);
        uint64_t health_factor(const asset& price, const asset& collateral, const uint128_t& accrued_interest, const global& g);
        asset interest_as_lswax(const listings& loan);
        void internal_finalize_listing(listings& loan, balances& lender, balances& borrower, global& g);
        void internal_foreclose_listing(listings& loan, balances& lender, balances& borrower, global& g);
        void internal_liquidate_listing(listings& loan, balances& lender, balances& borrower, balances& liquidator, global& g);
        bool is_admin(global& g, const name& user);
        inline uint64_t now();
        uint128_t owed(const listings& loan);
        vector<string> parse_memo(string memo);
        void set_balance(const balances& balance);
        void set_listing(const listings& listing);
        void set_offer(const offers& offer, const uint64_t& listing_id);
        bool token_exists(const extended_symbol& token);
        void transfer_nfts(const name& user, const vector<uint64_t>& asset_ids, const std::string& memo);
        void transfer_tokens(const name& user, const asset& amount_to_send, const name& contract, const std::string& memo);
        void update_loan(listings& loan);
        inline asset wax_asset(const int64_t& amount);

        // Log Functions
        void log_balances(const vector<balances>& bals);
        void log_listings(const vector<listings>& loans);
        void log_new_loan(const listings& loan, const vector<logged_nft>& nfts);
        void log_offer(const uint64_t& listing_id, const offers& offer);
    
        // Safemath
        using uint256_t = math::wide_integer::uint256_t;

        int64_t mulDiv(const uint64_t& a, const uint64_t& b, const uint128_t& denominator);
        uint128_t mulDiv128(const uint128_t& a, const uint128_t& b, const uint128_t& denominator);          

};



