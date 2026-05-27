const express = require("express");
const app = express();
app.use(express.json());

const deals = {};
let nextId = 1;

app.post("/bex/create", (req, res) => {
    const { supplier, fundingGoal, settlementAmount, dueDateDays } = req.body;

    if (!supplier || !fundingGoal || !settlementAmount || !dueDateDays) {
        return res.status(400).json({ error: "Missing required fields" });
    }

    const maxInvestorPayout = fundingGoal + Math.round(fundingGoal * 0.025);

    if (settlementAmount < maxInvestorPayout) {
        return res.status(400).json({
            error: `Invalid amounts. For a funding goal of €${fundingGoal}, the settlement amount must be at least €${maxInvestorPayout} to cover investor returns.`
        });
    }

    const id = nextId++;
    deals[id] = {
        id,
        supplier,
        fundingGoal,
        settlementAmount,
        dueDateDays,
        totalRaised: 0,
        investments: {},
        settled: false,
        defaulted: false,
    };

    res.status(201).json({ message: "BEX created successfully", deal: deals[id] });
});

app.post("/bex/:id/fund", (req, res) => {
    const deal = deals[req.params.id];
    if (!deal) {
        return res.status(404).json({ error: "BEX not found" });
    }

    if (deal.settled) {
        return res.status(400).json({ error: "BEX is already settled" });
    }
    if (deal.defaulted) {
        return res.status(400).json({ error: "BEX has defaulted" });
    }

    const { investor, amount } = req.body;
    if (deal.totalRaised + amount > deal.fundingGoal) {
        return res.status(400).json({ error: "Amount exceeds remaining funding goal" });
    }

    deal.investments[investor] = (deal.investments[investor] || 0) + amount;
    deal.totalRaised += amount;

    res.json({
        message: `${investor} funded €${amount}. Supplier received €${amount} instantly.`,
        totalRaised: deal.totalRaised,
        remainingToFund: deal.fundingGoal - deal.totalRaised
    });
});

app.post("/bex/:id/settle", (req, res) => {
    const deal = deals[req.params.id];
    if (!deal) {
        return res.status(404).json({ error: "BEX not found" });
    }

    if (deal.settled) {
        return res.status(400).json({ error: "BEX is already settled" });
    }
    if (deal.defaulted) {
        return res.status(400).json({ error: "BEX has defaulted" });
    }

    const { buyerPayment } = req.body;
    if (buyerPayment !== deal.settlementAmount) {
        return res.status(400).json({ error: "Incorrect payment amount" });
    }

    deal.settled = true;
    const payouts = {};
    let totalDistributed = 0;

    for (const [investor, investment] of Object.entries(deal.investments)) {
        const investorProfit = Math.round(investment * 0.025);
        const totalInvestorPayout = investment + investorProfit;

        totalDistributed += totalInvestorPayout;
        payouts[investor] = {
            invested: investment,
            profit: investorProfit,
            totalReceived: totalInvestorPayout
        };
    }

    const supplierShare = deal.fundingGoal - deal.totalRaised;
    if (supplierShare > 0) {
        totalDistributed += supplierShare;
        payouts[deal.supplier] = {
            unfundedPrincipalReturned: supplierShare,
            profit: 0,
            totalReceived: supplierShare
        };
    }

    const heritaFee = deal.settlementAmount - totalDistributed;
    payouts["Herita_Platform"] = {
        platformFeeEarned: heritaFee
    };

    res.json({
        message: "Buyer paid. Earnings distributed to Investors and Herita.",
        payouts
    });
});

app.post("/bex/:id/default", (req, res) => {
    const deal = deals[req.params.id];
    if (!deal) {
        return res.status(404).json({ error: "BEX not found" });
    }

    if (deal.settled) {
        return res.status(400).json({ error: "BEX is already settled" });
    }

    deal.defaulted = true;
    res.json({ message: "BEX flagged as defaulted.", deal });
});

app.listen(3000, () => {
    console.log("API running on http://localhost:3000");
});
