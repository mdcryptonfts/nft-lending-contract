// Error Messages
const ERR_LISTING_DOESNT_EXIST = "eosio_assert: listing ID not found";
const ERR_NO_BALANCE = "eosio_assert: balance not found";

// Enums
const STATUSES = Object.freeze({ AWAITING_DEPOSIT: 0, DEPOSIT_MADE: 1, BORROWED: 2, LIQUIDATED: 3 });

const lswax = (amount) => {
    return `${parseFloat(amount).toFixed(8)} LSWAX`
}

const swax = (amount) => {
    return `${parseFloat(amount).toFixed(8)} SWAX`
}

const wax = (amount) => {
    //console.log(`${parseFloat(amount).toFixed(8)} WAX`);
    return `${parseFloat(amount).toFixed(8)} WAX`
}

module.exports = {
    ERR_LISTING_DOESNT_EXIST,
    ERR_NO_BALANCE,
    STATUSES,
    lswax,
    swax,
    wax
}