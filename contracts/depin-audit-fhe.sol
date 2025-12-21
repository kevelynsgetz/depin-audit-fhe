pragma solidity ^0.8.24;

import { FHE, euint32, externalEuint32 } from "@fhevm/solidity/lib/FHE.sol";
import { ZamaEthereumConfig } from "@fhevm/solidity/config/ZamaConfig.sol";

contract DepinAuditFHE is ZamaEthereumConfig {
    
    struct AuditData {
        string nodeId;                    
        euint32 encryptedContribution;    
        uint256 publicValue1;             
        uint256 publicValue2;             
        string description;               
        address creator;                  
        uint256 timestamp;                
        uint32 decryptedContribution;     
        bool isVerified;                  
    }
    
    mapping(string => AuditData) public auditData;
    string[] public auditIds;
    
    event AuditDataCreated(string indexed auditId, address indexed creator);
    event DecryptionVerified(string indexed auditId, uint32 decryptedContribution);
    
    constructor() ZamaEthereumConfig() {
    }
    
    function createAuditData(
        string calldata auditId,
        string calldata nodeId,
        externalEuint32 encryptedContribution,
        bytes calldata inputProof,
        uint256 publicValue1,
        uint256 publicValue2,
        string calldata description
    ) external {
        require(bytes(auditData[auditId].nodeId).length == 0, "Audit data already exists");
        require(FHE.isInitialized(FHE.fromExternal(encryptedContribution, inputProof)), "Invalid encrypted input");
        
        auditData[auditId] = AuditData({
            nodeId: nodeId,
            encryptedContribution: FHE.fromExternal(encryptedContribution, inputProof),
            publicValue1: publicValue1,
            publicValue2: publicValue2,
            description: description,
            creator: msg.sender,
            timestamp: block.timestamp,
            decryptedContribution: 0,
            isVerified: false
        });
        
        FHE.allowThis(auditData[auditId].encryptedContribution);
        FHE.makePubliclyDecryptable(auditData[auditId].encryptedContribution);
        
        auditIds.push(auditId);
        emit AuditDataCreated(auditId, msg.sender);
    }
    
    function verifyDecryption(
        string calldata auditId, 
        bytes memory abiEncodedClearValue,
        bytes memory decryptionProof
    ) external {
        require(bytes(auditData[auditId].nodeId).length > 0, "Audit data does not exist");
        require(!auditData[auditId].isVerified, "Data already verified");
        
        bytes32[] memory cts = new bytes32[](1);
        cts[0] = FHE.toBytes32(auditData[auditId].encryptedContribution);
        
        FHE.checkSignatures(cts, abiEncodedClearValue, decryptionProof);
        
        uint32 decodedValue = abi.decode(abiEncodedClearValue, (uint32));
        
        auditData[auditId].decryptedContribution = decodedValue;
        auditData[auditId].isVerified = true;
        
        emit DecryptionVerified(auditId, decodedValue);
    }
    
    function getEncryptedContribution(string calldata auditId) external view returns (euint32) {
        require(bytes(auditData[auditId].nodeId).length > 0, "Audit data does not exist");
        return auditData[auditId].encryptedContribution;
    }
    
    function getAuditData(string calldata auditId) external view returns (
        string memory nodeId,
        uint256 publicValue1,
        uint256 publicValue2,
        string memory description,
        address creator,
        uint256 timestamp,
        bool isVerified,
        uint32 decryptedContribution
    ) {
        require(bytes(auditData[auditId].nodeId).length > 0, "Audit data does not exist");
        AuditData storage data = auditData[auditId];
        
        return (
            data.nodeId,
            data.publicValue1,
            data.publicValue2,
            data.description,
            data.creator,
            data.timestamp,
            data.isVerified,
            data.decryptedContribution
        );
    }
    
    function getAllAuditIds() external view returns (string[] memory) {
        return auditIds;
    }
    
    function isAvailable() public pure returns (bool) {
        return true;
    }
}