import React, { useState } from 'react';
import ContractDetailModal from './ContractDetailModal';
import '../../styles/contract/ContractList.css';

const ContractList = ({ contracts = [], onPay, onCancel, onConfirmReceived, currentUserId }) => {
  const [selectedContract, setSelectedContract] = useState(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [filter, setFilter] = useState('all');
  const [roleFilter, setRoleFilter] = useState('all'); // 'all', 'buy', 'sell'
  const [searchTerm, setSearchTerm] = useState('');
  const [dateFilter, setDateFilter] = useState('all'); // 'all', 'today', 'week', 'month', '3months', '6months', 'year'

  const handleViewDetail = (contract) => {
    setSelectedContract(contract);
    setIsModalOpen(true);
  };

  const handleCloseModal = () => {
    setIsModalOpen(false);
    setSelectedContract(null);
  };

  // Filter contracts by role (buy/sell) first
  const getContractsByRole = () => {
    if (!currentUserId) return contracts;
    
    if (roleFilter === 'buy') {
      return contracts.filter(c => Number(c.buyerId) === Number(currentUserId));
    } else if (roleFilter === 'sell') {
      return contracts.filter(c => Number(c.sellerId) === Number(currentUserId));
    }
    return contracts; // 'all'
  };

  // Get date range for date filter
  const getDateRange = (filterType) => {
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    
    switch (filterType) {
      case 'today':
        return { start: today, end: now };
      case 'week':
        const weekAgo = new Date(today);
        weekAgo.setDate(weekAgo.getDate() - 7);
        return { start: weekAgo, end: now };
      case 'month':
        const monthAgo = new Date(today);
        monthAgo.setMonth(monthAgo.getMonth() - 1);
        return { start: monthAgo, end: now };
      case '3months':
        const threeMonthsAgo = new Date(today);
        threeMonthsAgo.setMonth(threeMonthsAgo.getMonth() - 3);
        return { start: threeMonthsAgo, end: now };
      case '6months':
        const sixMonthsAgo = new Date(today);
        sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 6);
        return { start: sixMonthsAgo, end: now };
      case 'year':
        const yearAgo = new Date(today);
        yearAgo.setFullYear(yearAgo.getFullYear() - 1);
        return { start: yearAgo, end: now };
      default:
        return null;
    }
  };

  // Filter contracts by status, role, search term, and date
  const filteredContracts = () => {
    let filtered = getContractsByRole();
    
    // Filter by status
    if (filter !== 'all') {
      filtered = filtered.filter(c => c.status === filter);
    }
    
    // Filter by search term
    if (searchTerm.trim()) {
      const searchLower = searchTerm.toLowerCase().trim();
      filtered = filtered.filter(c => 
        (c.productName && c.productName.toLowerCase().includes(searchLower)) 
      );
    }
    
    // Filter by date
    if (dateFilter !== 'all') {
      const dateRange = getDateRange(dateFilter);
      if (dateRange) {
        filtered = filtered.filter(c => {
          if (!c.createdAt) return false;
          const contractDate = new Date(c.createdAt);
          return contractDate >= dateRange.start && contractDate <= dateRange.end;
        });
      }
    }
    
    // Sort by date - newest first (most recent createdAt or updatedAt)
    filtered.sort((a, b) => {
      const dateA = new Date(a.updatedAt || a.createdAt || 0);
      const dateB = new Date(b.updatedAt || b.createdAt || 0);
      return dateB - dateA; // Descending order (newest first)
    });
    
    return filtered;
  };

  // Helper function to filter by search and date (without status and role)
  const getFilteredBySearchAndDate = (contractsList) => {
    let filtered = [...contractsList];
    
    // Filter by search term
    if (searchTerm.trim()) {
      const searchLower = searchTerm.toLowerCase().trim();
      filtered = filtered.filter(c => 
        (c.contractCode && c.contractCode.toLowerCase().includes(searchLower)) ||
        (c.productName && c.productName.toLowerCase().includes(searchLower)) ||
        (c.buyerName && c.buyerName.toLowerCase().includes(searchLower)) ||
        (c.sellerName && c.sellerName.toLowerCase().includes(searchLower))
      );
    }
    
    // Filter by date
    if (dateFilter !== 'all') {
      const dateRange = getDateRange(dateFilter);
      if (dateRange) {
        filtered = filtered.filter(c => {
          if (!c.createdAt) return false;
          const contractDate = new Date(c.createdAt);
          return contractDate >= dateRange.start && contractDate <= dateRange.end;
        });
      }
    }
    
    return filtered;
  };

  const getStatusCount = (status) => {
    const roleFiltered = getContractsByRole();
    const searchAndDateFiltered = getFilteredBySearchAndDate(roleFiltered);
    return searchAndDateFiltered.filter(c => c.status === status).length;
  };

  const getRoleCount = (role) => {
    let contractsToCount = contracts;
    
    if (role === 'buy' && currentUserId) {
      contractsToCount = contracts.filter(c => Number(c.buyerId) === Number(currentUserId));
    } else if (role === 'sell' && currentUserId) {
      contractsToCount = contracts.filter(c => Number(c.sellerId) === Number(currentUserId));
    }
    
    const searchAndDateFiltered = getFilteredBySearchAndDate(contractsToCount);
    return searchAndDateFiltered.length;
  };

  const roleCategories = [
    { key: 'all', label: 'Tất cả', count: getRoleCount('all') },
    { key: 'buy', label: 'Hợp đồng mua', count: getRoleCount('buy') },
    { key: 'sell', label: 'Hợp đồng bán', count: getRoleCount('sell') }
  ];

  const categories = [
    { key: 'all', label: 'Tất cả', count: getContractsByRole().length },
    { key: 'PENDING', label: 'Đang chờ', count: getStatusCount('PENDING') },
    { key: 'SIGNED', label: 'Đã ký', count: getStatusCount('SIGNED') },
    { key: 'COMPLETED', label: 'Hoàn thành', count: getStatusCount('COMPLETED') },
    { key: 'CANCELLED', label: 'Đã hủy', count: getStatusCount('CANCELLED') }
  ];

  const getStatusBadge = (status) => {
    const statusConfig = {
      PENDING: { class: 'status-pending', label: 'Đang chờ ký' },
      SIGNED: { class: 'status-signed', label: 'Đã ký' },
      COMPLETED: { class: 'status-completed', label: 'Hoàn thành' },
      CANCELLED: { class: 'status-cancelled', label: 'Đã hủy' },
      DISPUTED: { class: 'status-disputed', label: 'Đang tranh chấp' }
    };
    const config = statusConfig[status] || { class: 'status-default', label: status };
    return <span className={`status-badge ${config.class}`}>{config.label}</span>;
  };

  const getPriceDisplay = (price) => {
    return new Intl.NumberFormat('vi-VN', {
      style: 'currency',
      currency: 'VND'
    }).format(price);
  };

  const formatDate = (dateString) => {
    if (!dateString) return '—';
    return new Date(dateString).toLocaleDateString('vi-VN', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  return (
    <div className="contract-list-container">
      <div className="contract-list-header">
        <h2 className="contract-list-title">Quản lý hợp đồng</h2>
        <p className="contract-list-subtitle">Theo dõi trạng thái, thanh toán và mốc thời gian của các hợp đồng</p>
      </div>

      <div className="contract-search-filter">
        <div className="search-box">
          <i className="bi bi-search"></i>
          <input
            type="text"
            placeholder="Tìm kiếm theo tên sản phẩm"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="search-input"
          />
          {searchTerm && (
            <button
              className="clear-search-btn"
              onClick={() => setSearchTerm('')}
              title="Xóa tìm kiếm"
            >
              <i className="bi bi-x-circle"></i>
            </button>
          )}
        </div>
        <div className="date-filter-box">
          <i className="bi bi-calendar"></i>
          <select
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            className="date-filter-select"
          >
            <option value="all">Tất cả thời gian</option>
            <option value="today">Hôm nay</option>
            <option value="week">7 ngày qua</option>
            <option value="month">30 ngày qua</option>
            <option value="3months">3 tháng qua</option>
            <option value="6months">6 tháng qua</option>
            <option value="year">1 năm qua</option>
          </select>
        </div>
      </div>

      <div className="contract-role-filter">
        <div className="contract-list-categories">
          {roleCategories.map(category => (
            <button
              key={category.key}
              className={`category-btn ${roleFilter === category.key ? 'active' : ''}`}
              onClick={() => setRoleFilter(category.key)}
            >
              <i className={`bi ${
                category.key === 'all' ? 'bi-grid' :
                category.key === 'buy' ? 'bi-cart' :
                'bi-shop'
              }`}></i>
              <span>{category.label}</span>
              <span className="category-count">{category.count}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="contract-toolbar">
        <div className="contract-list-categories">
          {categories.map(category => (
            <button
              key={category.key}
              className={`category-btn ${filter === category.key ? 'active' : ''}`}
              onClick={() => setFilter(category.key)}
            >
              <i className={`bi ${
                category.key === 'all' ? 'bi-grid' :
                category.key === 'PENDING' ? 'bi-hourglass-split' :
                category.key === 'SIGNED' ? 'bi-pen' :
                category.key === 'COMPLETED' ? 'bi-check2-circle' :
                'bi-x-circle'
              }`}></i>
              <span>{category.label}</span>
              <span className="category-count">{category.count}</span>
            </button>
          ))}
        </div>

        <div className="status-legend">
          <span className="legend-item legend-pending"><i className="bi bi-hourglass-split"></i> Đang chờ</span>
          <span className="legend-item legend-signed"><i className="bi bi-pen"></i> Đã ký</span>
          <span className="legend-item legend-completed"><i className="bi bi-check2-circle"></i> Hoàn thành</span>
          <span className="legend-item legend-cancelled"><i className="bi bi-x-circle"></i> Đã hủy</span>
        </div>
      </div>

      {filteredContracts().length === 0 ? (
        <div className="contract-list-empty">
          <div className="empty-icon">📄</div>
          <p>Không có hợp đồng nào</p>
        </div>
      ) : (
        <div className="contract-table-wrapper">
          <table className="contract-table">
            <thead>
              <tr>
                <th>Mã hợp đồng</th>
                <th>Ngày tạo</th>
                <th>Người mua</th>
                <th>Người bán</th>
                <th>Sản phẩm</th>
                <th>Giá thỏa thuận</th>
                <th>Trạng thái</th>
                <th>Hành động</th>
              </tr>
            </thead>
            <tbody>
              {filteredContracts().map(contract => (
                <tr key={contract.id}>
                  <td className="contract-code-cell">
                    <strong>{contract.contractCode || '—'}</strong>
                  </td>
                  <td>{formatDate(contract.createdAt)}</td>
                  <td>{contract.buyerName || '—'}</td>
                  <td>{contract.sellerName || '—'}</td>
                  <td className="product-name-cell">
                    <span title={contract.productName || '—'}>
                      {contract.productName || '—'}
                    </span>
                  </td>
                  <td className="price-cell">
                    <strong>{getPriceDisplay(contract.agreedPrice || 0)}</strong>
                  </td>
                  <td>{getStatusBadge(contract.status)}</td>
                  <td className="action-cell">
                    <button
                      className="btn-view-detail-table"
                      onClick={() => handleViewDetail(contract)}
                    >
                      <i className="bi bi-eye"></i>
                      Xem chi tiết
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {selectedContract && (
        <ContractDetailModal
          contract={selectedContract}
          isOpen={isModalOpen}
          onClose={handleCloseModal}
          currentUserId={currentUserId}
          onPay={onPay}
          onConfirmReceived={onConfirmReceived}
        />
      )}
    </div>
  );
};

export default ContractList;
