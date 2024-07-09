#pragma once

// Functions

void lending::log_balances(const vector<balances>& bals){
    action( active_perm(), _self, "logbalances"_n, std::tuple{ bals } ).send();
}

void lending::log_listings(const vector<listings>& loans){
    action( active_perm(), _self, "loglistings"_n, std::tuple{ loans } ).send();
}

void lending::log_new_loan(const listings& loan, const vector<logged_nft>& nfts){
    action( active_perm(), _self, "lognewloan"_n, std::tuple{ loan, nfts } ).send();
}

void lending::log_offer(const uint64_t& listing_id, const offers& offer){
    action( active_perm(), _self, "logoffer"_n, std::tuple{ listing_id, offer } ).send();
}

// Actions

ACTION lending::logbalances(const vector<balances>& bals){
    require_auth( _self );
}

ACTION lending::loglistings(const vector<listings>& loans){
    require_auth( _self );
}

ACTION lending::lognewloan(const listings& loan, const vector<logged_nft>& nfts){
    require_auth( _self );
}

ACTION lending::logoffer(const uint64_t& listing_id, const offers& offer){
    require_auth( _self );
}