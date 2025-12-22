import { ConnectButton } from '@rainbow-me/rainbowkit';
import '@rainbow-me/rainbowkit/styles.css';
import React, { useEffect, useState } from "react";
import { getContractReadOnly, getContractWithSigner } from "./components/useContract";
import "./App.css";
import { useAccount } from 'wagmi';
import { useFhevm, useEncrypt, useDecrypt } from '../fhevm-sdk/src';

interface DepinData {
  id: string;
  name: string;
  encryptedValue: number;
  publicValue1: number;
  publicValue2: number;
  description: string;
  creator: string;
  timestamp: number;
  isVerified: boolean;
  decryptedValue: number;
  region: string;
  computeUnits: number;
  rewardMultiplier: number;
}

const App: React.FC = () => {
  const { address, isConnected } = useAccount();
  const [loading, setLoading] = useState(true);
  const [depinData, setDepinData] = useState<DepinData[]>([]);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [creatingData, setCreatingData] = useState(false);
  const [transactionStatus, setTransactionStatus] = useState<{ visible: boolean; status: "pending" | "success" | "error"; message: string; }>({ 
    visible: false, 
    status: "pending", 
    message: "" 
  });
  const [newData, setNewData] = useState({ 
    name: "", 
    value: "", 
    region: "North", 
    computeUnits: "10", 
    description: "" 
  });
  const [selectedData, setSelectedData] = useState<DepinData | null>(null);
  const [fhevmInitializing, setFhevmInitializing] = useState(false);
  const [activeTab, setActiveTab] = useState("nodes");
  const [logStream, setLogStream] = useState<string[]>([
    "System initialized with FHE protocol",
    "DePIN network monitoring started",
    "Ready for encrypted contribution verification"
  ]);
  const [notificationCount, setNotificationCount] = useState(3);
  const [chartData, setChartData] = useState<number[]>([65, 59, 80, 81, 56, 55, 40]);

  const { status, initialize, isInitialized } = useFhevm();
  const { encrypt, isEncrypting} = useEncrypt();
  const { verifyDecryption, isDecrypting: fheIsDecrypting } = useDecrypt();

  useEffect(() => {
    const initFhevmAfterConnection = async () => {
      if (!isConnected) return;
      if (isInitialized || fhevmInitializing) return;
      
      try {
        setFhevmInitializing(true);
        await initialize();
      } catch (error) {
        setTransactionStatus({ 
          visible: true, 
          status: "error", 
          message: "FHEVM initialization failed" 
        });
        setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      } finally {
        setFhevmInitializing(false);
      }
    };

    initFhevmAfterConnection();
  }, [isConnected, isInitialized, initialize, fhevmInitializing]);

  useEffect(() => {
    const loadData = async () => {
      try {
        const contract = await getContractReadOnly();
        if (!contract) {
          setDepinData([]);
          return;
        }
        
        const businessIds = await contract.getAllBusinessIds();
        const dataList: DepinData[] = [];
        
        for (const businessId of businessIds) {
          try {
            const data = await contract.getBusinessData(businessId);
            dataList.push({
              id: businessId,
              name: data.name,
              encryptedValue: 0,
              publicValue1: Number(data.publicValue1) || 0,
              publicValue2: Number(data.publicValue2) || 0,
              description: data.description,
              creator: data.creator,
              timestamp: Number(data.timestamp),
              isVerified: data.isVerified,
              decryptedValue: Number(data.decryptedValue) || 0,
              region: ["North", "South", "East", "West"][Number(data.publicValue1) % 4],
              computeUnits: Number(data.publicValue1) * 100 + Number(data.publicValue2) * 10,
              rewardMultiplier: 1 + (Number(data.publicValue2) / 100)
            });
          } catch (e) {
            console.error('Error loading data:', e);
          }
        }
        
        setDepinData(dataList);
      } catch (e) {
        console.error('Failed to load data:', e);
        setDepinData([]);
      } finally {
        setLoading(false);
      }
    };

    loadData();
  }, [isConnected]);

  const handleCreateClick = () => {
    if (!isConnected) {
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "Connect wallet to create data" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return;
    }
    
    if (!isInitialized || fhevmInitializing) {
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "FHEVM initializing" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return;
    }
    
    setShowCreateModal(true);
  };

  const createData = async () => {
    if (!isConnected || !address) { 
      setTransactionStatus({ visible: true, status: "error", message: "Connect wallet first" });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return; 
    }
    
    if (!isInitialized) {
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "FHEVM not initialized" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return;
    }
    
    setCreatingData(true);
    setTransactionStatus({ visible: true, status: "pending", message: "Creating with FHE encryption..." });
    
    try {
      const contract = await getContractWithSigner();
      if (!contract) throw new Error("No contract");
      
      const encryptedValue = parseInt(newData.value) || 0;
      const businessId = `depin-${Date.now()}`;
      
      const encryptedResult = await encrypt(await contract.getAddress(), address, encryptedValue);
      
      const tx = await contract.createBusinessData(
        businessId,
        newData.name,
        encryptedResult.encryptedData,
        encryptedResult.proof,
        parseInt(newData.computeUnits) || 0,
        Math.floor(Math.random() * 100),
        newData.description
      );
      
      setTransactionStatus({ visible: true, status: "pending", message: "Confirming transaction..." });
      await tx.wait();
      
      setLogStream(prev => [`✅ New DePIN node created: ${newData.name}`, ...prev.slice(0, 9)]);
      setNotificationCount(prev => prev + 1);
      
      setTransactionStatus({ visible: true, status: "success", message: "Data created successfully!" });
      setTimeout(() => {
        setTransactionStatus({ visible: false, status: "pending", message: "" });
      }, 2000);
      
      const loadData = async () => {
        const contract = await getContractReadOnly();
        if (!contract) return;
        
        const businessIds = await contract.getAllBusinessIds();
        const dataList: DepinData[] = [];
        
        for (const businessId of businessIds) {
          try {
            const data = await contract.getBusinessData(businessId);
            dataList.push({
              id: businessId,
              name: data.name,
              encryptedValue: 0,
              publicValue1: Number(data.publicValue1) || 0,
              publicValue2: Number(data.publicValue2) || 0,
              description: data.description,
              creator: data.creator,
              timestamp: Number(data.timestamp),
              isVerified: data.isVerified,
              decryptedValue: Number(data.decryptedValue) || 0,
              region: ["North", "South", "East", "West"][Number(data.publicValue1) % 4],
              computeUnits: Number(data.publicValue1) * 100 + Number(data.publicValue2) * 10,
              rewardMultiplier: 1 + (Number(data.publicValue2) / 100)
            });
          } catch (e) {
            console.error('Error loading data:', e);
          }
        }
        
        setDepinData(dataList);
      };

      await loadData();
      setShowCreateModal(false);
      setNewData({ 
        name: "", 
        value: "", 
        region: "North", 
        computeUnits: "10", 
        description: "" 
      });
    } catch (e: any) {
      const errorMessage = e.message?.includes("user rejected transaction") 
        ? "Transaction rejected" 
        : "Submission failed: " + (e.message || "Unknown error");
      setTransactionStatus({ visible: true, status: "error", message: errorMessage });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
    } finally { 
      setCreatingData(false); 
    }
  };

  const handleDecryptClick = async (businessId: string) => {
    if (!isConnected) {
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "Connect wallet to decrypt" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return null;
    }
    
    if (!isInitialized) {
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "FHEVM not initialized" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return null;
    }
    
    return await decryptData(businessId);
  };

  const decryptData = async (businessId: string): Promise<number | null> => {
    if (!isConnected || !address) { 
      setTransactionStatus({ visible: true, status: "error", message: "Connect wallet first" });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return null; 
    }
    
    try {
      const contractRead = await getContractReadOnly();
      if (!contractRead) return null;
      
      const data = await contractRead.getBusinessData(businessId);
      if (data.isVerified) {
        setTransactionStatus({ 
          visible: true, 
          status: "success", 
          message: "Data already verified" 
        });
        setTimeout(() => {
          setTransactionStatus({ visible: false, status: "pending", message: "" });
        }, 2000);
        return Number(data.decryptedValue);
      }
      
      const contractWrite = await getContractWithSigner();
      if (!contractWrite) return null;
      
      const encryptedValueHandle = await contractRead.getEncryptedValue(businessId);
      
      const result = await verifyDecryption(
        [encryptedValueHandle],
        await contractWrite.getAddress(),
        (abiEncodedClearValues: string, decryptionProof: string) => 
          contractWrite.verifyDecryption(businessId, abiEncodedClearValues, decryptionProof)
      );
      
      setTransactionStatus({ visible: true, status: "pending", message: "Verifying decryption..." });
      
      const clearValue = result.decryptionResult.clearValues[encryptedValueHandle];
      
      setLogStream(prev => [`🔓 FHE decryption verified: ${businessId}`, ...prev.slice(0, 9)]);
      setNotificationCount(prev => prev + 1);
      
      setTransactionStatus({ visible: true, status: "success", message: "Data decrypted successfully!" });
      setTimeout(() => {
        setTransactionStatus({ visible: false, status: "pending", message: "" });
      }, 2000);
      
      const loadData = async () => {
        const contract = await getContractReadOnly();
        if (!contract) return;
        
        const businessIds = await contract.getAllBusinessIds();
        const dataList: DepinData[] = [];
        
        for (const businessId of businessIds) {
          try {
            const data = await contract.getBusinessData(businessId);
            dataList.push({
              id: businessId,
              name: data.name,
              encryptedValue: 0,
              publicValue1: Number(data.publicValue1) || 0,
              publicValue2: Number(data.publicValue2) || 0,
              description: data.description,
              creator: data.creator,
              timestamp: Number(data.timestamp),
              isVerified: data.isVerified,
              decryptedValue: Number(data.decryptedValue) || 0,
              region: ["North", "South", "East", "West"][Number(data.publicValue1) % 4],
              computeUnits: Number(data.publicValue1) * 100 + Number(data.publicValue2) * 10,
              rewardMultiplier: 1 + (Number(data.publicValue2) / 100)
            });
          } catch (e) {
            console.error('Error loading data:', e);
          }
        }
        
        setDepinData(dataList);
      };

      await loadData();
      return Number(clearValue);
      
    } catch (e: any) { 
      if (e.message?.includes("Data already verified")) {
        setTransactionStatus({ 
          visible: true, 
          status: "success", 
          message: "Data already verified" 
        });
        setTimeout(() => {
          setTransactionStatus({ visible: false, status: "pending", message: "" });
        }, 2000);
        return null;
      }
      
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "Decryption failed" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return null; 
    }
  };

  const handleCheckAvailability = async () => {
    try {
      const contract = await getContractReadOnly();
      if (!contract) throw new Error("No contract");
      
      const isAvailable = await contract.isAvailable();
      if (isAvailable) {
        setTransactionStatus({ 
          visible: true, 
          status: "success", 
          message: "FHE contract is available" 
        });
        setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 2000);
      }
    } catch (e) {
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "Availability check failed" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 2000);
    }
  };

  const renderTopology = () => {
    return (
      <div className="topology-container">
        <div className="topology-node center">
          <div className="node-pulse"></div>
          <div className="node-label">FHE Core</div>
        </div>
        {depinData.slice(0, 6).map((node, i) => (
          <div 
            key={node.id} 
            className={`topology-node node-${i + 1} ${node.isVerified ? 'verified' : ''}`}
            onClick={() => setSelectedData(node)}
          >
            <div className="node-status"></div>
            <div className="node-label">{node.name}</div>
          </div>
        ))}
        <div className="topology-connections">
          {[...Array(6)].map((_, i) => (
            <div key={i} className="connection-line"></div>
          ))}
        </div>
      </div>
    );
  };

  const renderChart = () => {
    return (
      <div className="chart-container">
        <div className="chart-header">
          <h3>Contribution Metrics</h3>
          <div className="chart-legend">
            <div className="legend-item">
              <span className="legend-color compute"></span>
              <span>Compute Units</span>
            </div>
            <div className="legend-item">
              <span className="legend-color reward"></span>
              <span>Reward Multiplier</span>
            </div>
          </div>
        </div>
        <div className="chart-bars">
          {chartData.map((value, index) => (
            <div key={index} className="chart-bar">
              <div className="bar-value">{value}</div>
              <div 
                className="bar-fill compute" 
                style={{ height: `${value}%` }}
              ></div>
              <div 
                className="bar-fill reward" 
                style={{ height: `${value * 0.8}%` }}
              ></div>
              <div className="bar-label">Node {index + 1}</div>
            </div>
          ))}
        </div>
      </div>
    );
  };

  if (loading) return (
    <div className="loading-screen">
      <div className="fhe-spinner"></div>
      <p>Initializing FHE Audit System</p>
    </div>
  );

  return (
    <div className="app-container">
      <div className="notification-banner">
        <div className="notification-icon">🔔</div>
        <div className="notification-text">
          Real-time FHE verification active. {depinData.filter(d => d.isVerified).length} nodes verified.
        </div>
        <button className="notification-clear" onClick={() => setNotificationCount(0)}>
          Clear ({notificationCount})
        </button>
      </div>

      <header className="app-header">
        <div className="logo-section">
          <div className="logo-icon">🔐</div>
          <div>
            <h1>DePIN FHE Audit</h1>
            <p className="tagline">Privacy-Preserving Contribution Verification</p>
          </div>
        </div>
        
        <div className="header-controls">
          <div className="tabs">
            <button 
              className={`tab ${activeTab === "nodes" ? "active" : ""}`}
              onClick={() => setActiveTab("nodes")}
            >
              Nodes
            </button>
            <button 
              className={`tab ${activeTab === "analytics" ? "active" : ""}`}
              onClick={() => setActiveTab("analytics")}
            >
              Analytics
            </button>
            <button 
              className={`tab ${activeTab === "logs" ? "active" : ""}`}
              onClick={() => setActiveTab("logs")}
            >
              Log Stream
            </button>
          </div>
          
          <div className="header-actions">
            <button 
              onClick={handleCheckAvailability}
              className="availability-btn"
            >
              Check FHE
            </button>
            <button 
              onClick={handleCreateClick} 
              className={`create-btn ${!isConnected || !isInitialized ? 'disabled' : ''}`}
            >
              + Add Node
            </button>
            <ConnectButton accountStatus="address" chainStatus="icon" showBalance={false}/>
          </div>
        </div>
      </header>
      
      <div className="main-layout">
        <div className="left-panel">
          <div className="panel-header">
            <h2>Network Topology</h2>
            <div className="panel-stats">
              <div className="stat">
                <span className="stat-label">Active Nodes</span>
                <span className="stat-value">{depinData.length}</span>
              </div>
              <div className="stat">
                <span className="stat-label">Verified</span>
                <span className="stat-value">{depinData.filter(d => d.isVerified).length}</span>
              </div>
            </div>
          </div>
          
          <div className="topology-view">
            {renderTopology()}
            {renderChart()}
          </div>
          
          <div className="metrics-panel">
            <div className="metric-card">
              <div className="metric-icon">⚡</div>
              <div className="metric-content">
                <div className="metric-value">
                  {depinData.reduce((sum, d) => sum + d.computeUnits, 0).toLocaleString()}
                </div>
                <div className="metric-label">Compute Units</div>
              </div>
            </div>
            <div className="metric-card">
              <div className="metric-icon">💰</div>
              <div className="metric-content">
                <div className="metric-value">
                  {depinData.reduce((sum, d) => sum + (d.computeUnits * d.rewardMultiplier), 0).toFixed(2)}
                </div>
                <div className="metric-label">Total Rewards</div>
              </div>
            </div>
            <div className="metric-card">
              <div className="metric-icon">🌍</div>
              <div className="metric-content">
                <div className="metric-value">
                  {[...new Set(depinData.map(d => d.region))].length}
                </div>
                <div className="metric-label">Regions</div>
              </div>
            </div>
            <div className="metric-card">
              <div className="metric-icon">🔐</div>
              <div className="metric-content">
                <div className="metric-value">
                  {depinData.filter(d => d.isVerified).length}
                </div>
                <div className="metric-label">FHE Verified</div>
              </div>
            </div>
          </div>
        </div>
        
        <div className="right-panel">
          <div className="panel-header">
            <h2>DePIN Nodes</h2>
            <button 
              onClick={() => {
                const loadData = async () => {
                  setIsRefreshing(true);
                  try {
                    const contract = await getContractReadOnly();
                    if (!contract) {
                      setDepinData([]);
                      return;
                    }
                    
                    const businessIds = await contract.getAllBusinessIds();
                    const dataList: DepinData[] = [];
                    
                    for (const businessId of businessIds) {
                      try {
                        const data = await contract.getBusinessData(businessId);
                        dataList.push({
                          id: businessId,
                          name: data.name,
                          encryptedValue: 0,
                          publicValue1: Number(data.publicValue1) || 0,
                          publicValue2: Number(data.publicValue2) || 0,
                          description: data.description,
                          creator: data.creator,
                          timestamp: Number(data.timestamp),
                          isVerified: data.isVerified,
                          decryptedValue: Number(data.decryptedValue) || 0,
                          region: ["North", "South", "East", "West"][Number(data.publicValue1) % 4],
                          computeUnits: Number(data.publicValue1) * 100 + Number(data.publicValue2) * 10,
                          rewardMultiplier: 1 + (Number(data.publicValue2) / 100)
                        });
                      } catch (e) {
                        console.error('Error loading data:', e);
                      }
                    }
                    
                    setDepinData(dataList);
                    setLogStream(prev => ["🔄 Node list refreshed", ...prev.slice(0, 9)]);
                  } catch (e) {
                    console.error('Failed to load data:', e);
                  } finally {
                    setIsRefreshing(false);
                  }
                };

                loadData();
              }}
              className="refresh-btn"
              disabled={isRefreshing}
            >
              {isRefreshing ? "Refreshing..." : "Refresh"}
            </button>
          </div>
          
          <div className="data-list">
            {depinData.length === 0 ? (
              <div className="empty-state">
                <div className="empty-icon">🔍</div>
                <p>No DePIN nodes found</p>
                <button 
                  onClick={handleCreateClick}
                  className="create-btn"
                >
                  Add First Node
                </button>
              </div>
            ) : (
              <div className="table-container">
                <table>
                  <thead>
                    <tr>
                      <th>Node</th>
                      <th>Region</th>
                      <th>Compute</th>
                      <th>Status</th>
                      <th>Reward</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {depinData.map((item, index) => (
                      <tr 
                        key={item.id} 
                        className={selectedData?.id === item.id ? "selected" : ""}
                        onClick={() => setSelectedData(item)}
                      >
                        <td>
                          <div className="node-info">
                            <div className="node-name">{item.name}</div>
                            <div className="node-creator">
                              {item.creator.substring(0, 6)}...{item.creator.substring(38)}
                            </div>
                          </div>
                        </td>
                        <td>
                          <span className="region-badge">{item.region}</span>
                        </td>
                        <td>{item.computeUnits.toLocaleString()}</td>
                        <td>
                          <span className={`status-badge ${item.isVerified ? "verified" : "pending"}`}>
                            {item.isVerified ? "✅ Verified" : "🔐 Encrypted"}
                          </span>
                        </td>
                        <td>
                          <span className="reward-badge">×{item.rewardMultiplier.toFixed(2)}</span>
                        </td>
                        <td>
                          {!item.isVerified ? (
                            <button 
                              onClick={(e) => {
                                e.stopPropagation();
                                handleDecryptClick(item.id);
                              }}
                              className="decrypt-btn"
                              disabled={!isConnected || fhevmInitializing}
                            >
                              Verify
                            </button>
                          ) : (
                            <span className="decrypted-value">
                              {item.decryptedValue}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
          
          <div className="log-panel">
            <div className="panel-header">
              <h3>FHE Audit Logs</h3>
            </div>
            <div className="log-stream">
              {logStream.map((log, index) => (
                <div key={index} className="log-entry">
                  <span className="log-time">
                    {new Date(Date.now() - index * 60000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
                  <span className="log-message">{log}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
      
      {showCreateModal && (
        <div className="modal-overlay">
          <div className="create-modal">
            <div className="modal-header">
              <h2>Register DePIN Node</h2>
              <button onClick={() => setShowCreateModal(false)} className="close-modal">&times;</button>
            </div>
            
            <div className="modal-body">
              <div className="fhe-notice">
                <div className="notice-icon">🔐</div>
                <div className="notice-content">
                  <strong>FHE-Encrypted Contribution Data</strong>
                  <p>Node value encrypted with Fully Homomorphic Encryption</p>
                </div>
              </div>
              
              <div className="form-group">
                <label>Node Name *</label>
                <input 
                  type="text" 
                  value={newData.name} 
                  onChange={(e) => setNewData({...newData, name: e.target.value})}
                  placeholder="Enter node identifier..."
                />
              </div>
              
              <div className="form-group">
                <label>Contribution Value (Integer) *</label>
                <input 
                  type="number" 
                  value={newData.value} 
                  onChange={(e) => setNewData({...newData, value: e.target.value})}
                  placeholder="Enter contribution value..."
                  min="0"
                  step="1"
                />
                <div className="input-hint">FHE-encrypted on-chain</div>
              </div>
              
              <div className="form-group">
                <label>Geographic Region</label>
                <select 
                  value={newData.region} 
                  onChange={(e) => setNewData({...newData, region: e.target.value})}
                >
                  <option value="North">North</option>
                  <option value="South">South</option>
                  <option value="East">East</option>
                  <option value="West">West</option>
                </select>
              </div>
              
              <div className="form-group">
                <label>Compute Units</label>
                <input 
                  type="number" 
                  value={newData.computeUnits} 
                  onChange={(e) => setNewData({...newData, computeUnits: e.target.value})}
                  placeholder="Enter compute units..."
                  min="0"
                />
              </div>
              
              <div className="form-group">
                <label>Description</label>
                <textarea 
                  value={newData.description} 
                  onChange={(e) => setNewData({...newData, description: e.target.value})}
                  placeholder="Enter node description..."
                  rows={3}
                />
              </div>
            </div>
            
            <div className="modal-footer">
              <button onClick={() => setShowCreateModal(false)} className="cancel-btn">Cancel</button>
              <button 
                onClick={createData} 
                disabled={creatingData || isEncrypting || !newData.name || !newData.value}
                className="submit-btn"
              >
                {creatingData || isEncrypting ? "Encrypting..." : "Register Node"}
              </button>
            </div>
          </div>
        </div>
      )}
      
      {selectedData && (
        <div className="modal-overlay">
          <div className="detail-modal">
            <div className="modal-header">
              <h2>Node Details</h2>
              <button onClick={() => setSelectedData(null)} className="close-modal">&times;</button>
            </div>
            
            <div className="modal-body">
              <div className="node-details">
                <div className="detail-row">
                  <span className="detail-label">Node Name:</span>
                  <span className="detail-value">{selectedData.name}</span>
                </div>
                <div className="detail-row">
                  <span className="detail-label">Creator:</span>
                  <span className="detail-value">{selectedData.creator}</span>
                </div>
                <div className="detail-row">
                  <span className="detail-label">Region:</span>
                  <span className="detail-value region-badge">{selectedData.region}</span>
                </div>
                <div className="detail-row">
                  <span className="detail-label">Compute Units:</span>
                  <span className="detail-value">{selectedData.computeUnits.toLocaleString()}</span>
                </div>
                <div className="detail-row">
                  <span className="detail-label">Reward Multiplier:</span>
                  <span className="detail-value reward-badge">×{selectedData.rewardMultiplier.toFixed(2)}</span>
                </div>
                <div className="detail-row">
                  <span className="detail-label">Registered:</span>
                  <span className="detail-value">
                    {new Date(selectedData.timestamp * 1000).toLocaleString()}
                  </span>
                </div>
              </div>
              
              <div className="encryption-section">
                <h3>FHE Encryption Status</h3>
                <div className="fhe-status">
                  <div className="status-indicator">
                    <div className={`status-icon ${selectedData.isVerified ? "verified" : "encrypted"}`}>
                      {selectedData.isVerified ? "✓" : "🔐"}
                    </div>
                    <div className="status-content">
                      <div className="status-title">
                        {selectedData.isVerified ? "On-Chain Verified" : "FHE-Encrypted"}
                      </div>
                      <div className="status-description">
                        {selectedData.isVerified 
                          ? "Data decrypted and verified on-chain" 
                          : "Data encrypted with FHE, ready for verification"}
                      </div>
                    </div>
                  </div>
                  
                  {!selectedData.isVerified && (
                    <button 
                      onClick={() => handleDecryptClick(selectedData.id)}
                      disabled={!isConnected || fhevmInitializing}
                      className="verify-btn"
                    >
                      {!isConnected ? "Connect Wallet" : 
                       fhevmInitializing ? "Initializing..." : 
                       "Verify with FHE"}
                    </button>
                  )}
                  
                  {selectedData.isVerified && (
                    <div className="decrypted-value-display">
                      <div className="value-label">Decrypted Value:</div>
                      <div className="value-number">{selectedData.decryptedValue}</div>
                    </div>
                  )}
                </div>
                
                <div className="fhe-process">
                  <div className="process-step active">
                    <div className="step-number">1</div>
                    <div className="step-content">Encrypted On-Chain</div>
                  </div>
                  <div className="process-arrow">→</div>
                  <div className={`process-step ${selectedData.isVerified ? "active" : ""}`}>
                    <div className="step-number">2</div>
                    <div className="step-content">Offline Decryption</div>
                  </div>
                  <div className="process-arrow">→</div>
                  <div className={`process-step ${selectedData.isVerified ? "active" : ""}`}>
                    <div className="step-number">3</div>
                    <div className="step-content">On-Chain Verify</div>
                  </div>
                </div>
              </div>
            </div>
            
            <div className="modal-footer">
              <button onClick={() => setSelectedData(null)} className="close-btn">Close</button>
            </div>
          </div>
        </div>
      )}
      
      {transactionStatus.visible && (
        <div className="notification-toast">
          <div className={`toast-content ${transactionStatus.status}`}>
            <div className="toast-icon">
              {transactionStatus.status === "pending" && <div className="spinner"></div>}
              {transactionStatus.status === "success" && "✓"}
              {transactionStatus.status === "error" && "✗"}
            </div>
            <div className="toast-message">{transactionStatus.message}</div>
          </div>
        </div>
      )}
    </div>
  );
};

export default App;