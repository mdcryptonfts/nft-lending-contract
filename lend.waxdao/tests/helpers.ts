// Error Messages
const ERR_LISTING_DOESNT_EXIST = "eosio_assert: listing ID not found";

const lswax = (amount) => {
    return `${parseFloat(amount).toFixed(8)} LSWAX`
}

const swax = (amount) => {
    return `${parseFloat(amount).toFixed(8)} SWAX`
}

const wax = (amount) => {
    return `${parseFloat(amount).toFixed(8)} WAX`
}

module.exports = {
    ERR_LISTING_DOESNT_EXIST,
    lswax,
    swax,
    wax
}