const { nameToBigInt, TimePoint, expectToThrow } = require("@eosnetwork/vert");
const { Asset, Int64, Name, UInt64, UInt128, TimePointSec } = require('@wharfkit/antelope');
const { assert } = require("chai");

/**
 * Contracts Needed:
 * 
 * Atomicassets
 * token.fusion
 * eosio.token
 * dapp.fusion
 * 
 * Any dependencies AA has
 * Possibly cpu.fusion and/or pol.fusion (accounts should be fine instead of contracts)
 */