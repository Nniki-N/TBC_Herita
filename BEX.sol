pragma solidity ^0.8.35;

contract BEX {
    address public supplier;
    address public heritaPlatform;
    uint256 public fundingGoal;
    uint256 public settlementAmount;
    uint256 public dueDate;
    bool public settled;
    bool public defaulted;

    mapping(address => uint256) public investments;
    address[] public investors;
    uint256 public totalRaised;

    event Funded(address investor, uint256 amount);
    event Settled(uint256 totalPaid);
    event Payout(address recipient, uint256 amount);
    event Defaulted();

    constructor(
        address _supplier,
        address _heritaPlatform,
        uint256 _fundingGoal,
        uint256 _settlementAmount,
        uint256 _dueDateInDays
    ) {
        uint256 maxInvestorPayout = _fundingGoal + ((_fundingGoal * 25) / 1000);
        require(
            _settlementAmount >= maxInvestorPayout,
            "Settlement amount too low for 2.5% investor profit"
        );

        supplier = _supplier;
        heritaPlatform = _heritaPlatform;
        fundingGoal = _fundingGoal;
        settlementAmount = _settlementAmount;
        dueDate = block.timestamp + (_dueDateInDays * 1 days);
        settled = false;
        defaulted = false;
    }

    function fund() external payable {
        require(!settled, "BEX is already settled");
        require(!defaulted, "BEX has defaulted");
        require(msg.value > 0, "Must send some funds");
        require(totalRaised + msg.value <= fundingGoal, "Funding goal reached");

        if (investments[msg.sender] == 0) {
            investors.push(msg.sender);
        }

        investments[msg.sender] += msg.value;
        totalRaised += msg.value;

        payable(supplier).transfer(msg.value);
        emit Funded(msg.sender, msg.value);
    }

    function settle() external payable {
        require(!settled, "Already settled");
        require(!defaulted, "BEX has defaulted");
        require(block.timestamp <= dueDate, "Due date passed");
        require(msg.value == settlementAmount, "Wrong settlement amount");

        settled = true;
        emit Settled(msg.value);

        uint256 totalDistributed = 0;

        for (uint256 i = 0; i < investors.length; i++) {
            address investor = investors[i];
            uint256 investment = investments[investor];
            uint256 investorProfit = (investment * 25) / 1000;
            uint256 investorPayout = investment + investorProfit;

            totalDistributed += investorPayout;
            payable(investor).transfer(investorPayout);
            emit Payout(investor, investorPayout);
        }

        uint256 supplierShare = fundingGoal - totalRaised;
        if (supplierShare > 0) {
            totalDistributed += supplierShare;
            payable(supplier).transfer(supplierShare);
            emit Payout(supplier, supplierShare);
        }

        uint256 heritaFee = settlementAmount - totalDistributed;
        if (heritaFee > 0) {
            payable(heritaPlatform).transfer(heritaFee);
            emit Payout(heritaPlatform, heritaFee);
        }
    }

    function flagDefault() external {
        require(!settled, "Already settled");
        require(block.timestamp > dueDate, "Due date not passed yet");

        defaulted = true;
        emit Defaulted();
    }
}
