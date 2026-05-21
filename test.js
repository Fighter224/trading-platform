import yahooFinance from 'yahoo-finance2';
console.log(yahooFinance.default ? "Has default" : "No default");
console.log(typeof yahooFinance, Object.keys(yahooFinance));
