namespace waxdaobacker {
  struct AUTH_OBJECT {

    eosio::name   authorizer_name;
    eosio::name   claimer;
  };

  struct FUNGIBLE_TOKEN {
    eosio::asset    quantity;
    eosio::name     token_contract;
  };

  // Scoped by _self
  struct [[eosio::table]] backed_nfts {
    uint64_t                      asset_id;
    std::vector<FUNGIBLE_TOKEN>   backed_tokens;
    uint8_t                       is_claimable;
    eosio::name                   claimer;
    std::vector<AUTH_OBJECT>      received_auths;
    std::vector<AUTH_OBJECT>      required_auths;

    uint64_t primary_key() const { return asset_id; }
  };
  using nfts_table = eosio::multi_index<"backednfts"_n, backed_nfts
  >;
};