const { Blockchain, nameToBigInt, TimePoint, expectToThrow } = require("@eosnetwork/vert");
const { Asset, Int64, Name, UInt64, UInt128, TimePointSec } = require('@wharfkit/antelope');
const { assert } = require("chai");
const blockchain = new Blockchain();
const { lswax, swax, wax } = require("./helpers.ts")

const [a, b, c, d, e] = blockchain.createAccounts('mike', 'waxdao', 'fees.waxdao', 'eosio', 'alice')

const contracts = {
    atomicassets: blockchain.createContract('atomicassets', '../atomicassets/build/atomicassets'),
    lending: blockchain.createContract('lend.waxdao', 'build/lending'),
    fusion: blockchain.createContract('dapp.fusion', '../dapp.fusion/build/fusion'),
    lswax: blockchain.createContract('token.fusion', '../token.fusion/build/token'),
    wax: blockchain.createContract('eosio.token', '../eosio.token/build/token')
}

const scopes = {
    atomicassets: contracts.atomicassets.value,
    fusion: contracts.fusion.value,
    lending: contracts.lending.value
}

const initial_state = {
    chain_time: 1710460800,
    lswax_supply: `46116860184.27387903 LSWAX`,
    swax_supply: `46116860184.27387903 SWAX`,
    wax_supply: `46116860184.27387903 WAX`,
}

const setTime = async (seconds) => {
    const time = TimePointSec.fromInteger(seconds);
    return blockchain.setTime(time);    
}

function incrementTime(seconds = TEN_MINUTES) {
    const time = TimePointSec.fromInteger(seconds);
    return blockchain.addTime(time);
}

const getAllBalances = async (log = false) => {
    const bals = await contracts.lending.tables
        .balances(scopes.lending)
        .getTableRows()
    if(log){
        console.log('balances:')
        console.log(bals)  
    }
    return bals 
}

const getAtomicConfig = async (log = false) => {
    const g = await contracts.atomicassets.tables
        .config(scopes.atomicassets)
        .getTableRows()[0]
    if(log){
        console.log('atomic config:')
        console.log(g)  
    }
    return g  
}

const getAssets = async (user, log = false) => {
    const scope = Name.from(user).value.value
    const assets = await contracts.atomicassets.tables
        .assets(scope)
        .getTableRows()
    if(log){
        console.log('assets:')
        console.log(assets)  
    }
    return assets 
}

const getBalance = async (user, log = false) => {
    const bal = await contracts.lending.tables
        .balances(scopes.lending)
        .getTableRows(Name.from(user).value.value)[0]
    if(log){
        console.log(`${user}'s balance:`)
        console.log(bal)  
    }
    return bal 
}

const getFusionState = async (log = false) => {
    const g = await contracts.fusion.tables
        .global(scopes.fusion)
        .getTableRows()[0]
    if(log){
        console.log('fusion state:')
        console.log(g)  
    }
    return g    
}

const getLendingState = async (log = false) => {
    const g = await contracts.lending.tables
        .global(scopes.lending)
        .getTableRows()[0]
    if(log){
        console.log('lending state:')
        console.log(g)  
    }
    return g    
}

const getLoans = async (log = false) => {
    const loans = await contracts.lending.tables
        .listings(scopes.lending)
        .getTableRows()
    if(log){
        console.log('loans:')
        console.log(loans)  
    }
    return loans 
}

const getOffers = async (listing_id, log = false) => {
    const offers = await contracts.lending.tables
        .offers(BigInt(listing_id))
        .getTableRows()
    if(log){
        console.log('offers:')
        console.log(offers)  
    }
    return offers 
}

const collection_data = [
    { first: "name", second: ["string", "Test Col"] },
    { first: "description", second: ["string", "something blah"] },
    { first: "url", second: ["string", "https://hi.wtf"] },
    { first: "socials", second: ["string", JSON.stringify({ twitter: "", medium: "", facebook: "", github: "", discord: "", youtube: "", telegram: "" })] },
    { first: "creator_info", second: ["string", JSON.stringify({ country: "", address: "", city: "", zip: "", company: "", name: "", registration_number: "" })] },
    { first: "images", second: ["string", JSON.stringify({ banner_1920x500: "QmNkeGgWH9hBPNms5yPXBSwvsPeBLZsrnAHbqrSDGk2X35", logo_512x512: "QmcioWDWaSXx2MWN6vR7dbKWnDvHqvdmSzSXfaBfpxKNfK" })] }
];


const col_format = [
  {"name": "name", "type": "string"},
  {"name": "description", "type": "string"},
  {"name": "url", "type": "string"},
  {"name": "socials", "type": "string"},
  {"name": "creator_info", "type": "string"},
  {"name": "images", "type": "string"}
]

const schema_format = [
  {"name": "name", "type": "string"},
  {"name": "img", "type": "string"},
  {"name": "rarity", "type": "uint8"}
]

const init = async () => {
    await setTime(initial_state.chain_time);
    await contracts.lswax.actions.create(['dapp.fusion', initial_state.lswax_supply]).send();
    await contracts.lswax.actions.create(['dapp.fusion', initial_state.swax_supply]).send();
    await contracts.wax.actions.create(['eosio', initial_state.wax_supply]).send();
    await contracts.wax.actions.issue(['eosio', initial_state.wax_supply, 'issuing wax']).send('eosio@active');
    await contracts.wax.actions.transfer(['eosio', 'mike', wax(100000), 'sending wax to mike']).send('eosio@active');
    await contracts.wax.actions.transfer(['eosio', 'waxdao', wax(100000), 'sending wax to waxdao']).send('eosio@active');
    await contracts.wax.actions.transfer(['eosio', 'alice', wax(100000), 'sending wax to alice']).send('eosio@active');
    await contracts.wax.actions.transfer(['eosio', 'dapp.fusion', wax(1000), 'sending wax to dapp.fusion']).send('eosio@active');
    await contracts.lending.actions.init([]).send('lend.waxdao@active');
    await contracts.atomicassets.actions.init([]).send('atomicassets@active');
    await contracts.fusion.actions.init([wax(1000)]).send('dapp.fusion@active');
    await contracts.atomicassets.actions.admincoledit([col_format]).send('atomicassets@active')
    await contracts.atomicassets.actions.createcol(['mike', 'testcollec12', true, ['mike'], [], 0.1, collection_data]).send('mike@active');
    await contracts.atomicassets.actions.createschema(['mike', 'testcollec12', 'testschema', schema_format]).send('mike@active');
    await contracts.atomicassets.actions.mintasset(['mike', 'testcollec12', 'testschema', -1, 'mike', [], [], []]).send('mike@active');
    await contracts.atomicassets.actions.mintasset(['mike', 'testcollec12', 'testschema', -1, 'mike', [], [], []]).send('mike@active');
}

const stake = async (user, amount, liquify = false, liquify_amount = amount) => {
    const action = await contracts.fusion.actions.stake([user]).send(`${user}@active`);
    await contracts.wax.actions.transfer([user, 'dapp.fusion', wax(amount), 'stake']).send(`${user}@active`);
    if(liquify){
        await contracts.fusion.actions.liquify([user, swax(liquify_amount)]).send(`${user}@active`);
    }
}

module.exports = {
    a, b, c, d, e,
    blockchain,
    contracts,
    getAllBalances,
    getAssets,
    getBalance,
    getFusionState,
    getLendingState,
    getLoans,
    getOffers,
    incrementTime,
    init,
    initial_state,
    setTime,
    stake
}