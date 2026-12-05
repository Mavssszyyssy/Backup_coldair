import SearchableSelect from "../../common/SearchableSelect";
import LoadingSkeleton from "../../common/LoadingSkeleton";
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { QRCodeCanvas } from 'qrcode.react';
import { useLocation, useNavigate } from 'react-router-dom';
import AdminLayout from '../Common/AdminLayout';
import VisitFollowUpPanel from '../Common/VisitFollowUpPanel';
import { apiRequest } from '../../../config/api';
import { loadPageRequests } from '../../../config/loadPageRequests';
import { confirmDialog } from '../../../utils/dialog';
import { formatBusinessDateKey, getWorkOrderDateSelectionError, getWorkOrderDateWindow } from '../../../utils/dateTime';
import { useUser } from '../../../context/UserContext';
import { translateText } from '../../../utils/customerI18n';
import { appendAuditLog } from '../../../utils/auditLogs';
import './AdminOrders.css';

import { canCancelOrder, getOrderAction, hasDispatchStarted, needsDispatchedTaskRepair } from '../../../domain/orderActions';
import {
  ORDER_DATE_OPTIONS,
  ORDER_PAYMENT_OPTIONS,
  ORDER_WORKFLOW_OPTIONS,
  collectOrderBranches,
  countActiveOrderFilters,
  filterCustomerOrders,
} from './orderFilters';

const ORDER_PAGE_SIZE = 10;
const TIME_SLOT_OPTIONS = [
  '9:00 AM - 12:00 PM',
  '1:00 PM - 4:00 PM',
  '4:00 PM - 6:00 PM',
];



const getInventoryQrPayload = (serialNumber, storedQrCode = '') => {
  const serial = String(serialNumber || '').trim();
  const qrCode = String(storedQrCode || '').trim();
  if (qrCode) return qrCode;
  if (!serial) return '';
  return `AC_UNIT:${serial}`;
};

const getInventoryQrValue = (serialNumber, storedQrCode = '') => {
  // The mobile scanner accepts inventory tags directly; do not open a retired website.
  return getInventoryQrPayload(serialNumber, storedQrCode);
};

const buildOrderUnitQrPayload = (order = {}, item = {}, unitNumber = 1) =>
  [
    `ORDER:${order.orderCode || order.id || ''}`,
    `PRODUCT:${item.productId || item.sku || item.model || item.name || ''}`,
    `UNIT:${unitNumber}`,
  ].join('|');

const getOrderItemUnits = (item = {}, order = {}) => {
  const units = Array.isArray(item.serialUnits)
    ? item.serialUnits
        .map((unit) => ({
          serialNumber: String(unit?.serialNumber || '').trim(),
          qrCode: String(unit?.qrCode || '').trim(),
          branch: String(unit?.branch || '').trim(),
          status: String(unit?.status || '').trim(),
          productSku: String(unit?.productSku || '').trim(),
        }))
        .filter((unit) => unit.serialNumber || unit.qrCode)
    : [];

  if (units.length > 0) return units;

  if (Array.isArray(item.serialNumbers) && item.serialNumbers.length > 0) {
    return item.serialNumbers.map((serial, index) => ({
      serialNumber: String(serial || '').trim(),
      qrCode: buildOrderUnitQrPayload(order, item, index + 1),
      branch: String(item.sourceBranch || '').trim(),
      status: '',
      productSku: '',
      isOrderUnitFallback: true,
    }));
  }

  const quantity = Math.max(1, Number(item.quantity || 1));
  return Array.from({ length: quantity }, (_unused, index) => ({
    serialNumber: '',
    qrCode: buildOrderUnitQrPayload(order, item, index + 1),
    branch: String(item.sourceBranch || order.stockSourceBranch || order.customerBranch || '').trim(),
    status: 'pending inventory serial',
    productSku: String(item.sku || item.model || '').trim(),
    isOrderUnitFallback: true,
  }));
};

const formatDeliveryAddress = (address = {}) =>
  [
    address.street,
    address.barangay,
    address.city,
    address.province,
    address.region,
    address.postalCode,
  ]
    .map((part) => String(part || '').trim())
    .filter(Boolean)
    .join(', ');

const formatDateTime = (value) => {
  if (!value) return 'Not submitted';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: "Asia/Manila", timeZoneName: "short" });
};

const formatHorsepower = (item = {}) => {
  const parsed = Number(item.horsepower || String(item.specs || '').match(/(\d+(?:\.\d+)?)/)?.[1] || 0);
  return parsed > 0 ? `${parsed} HP` : 'Not specified';
};

const refundStatusLabel = (status = '') => {
  const normalized = String(status || '').toLowerCase();
  if (normalized === 'completed') return 'Refund completed';
  if (normalized === 'reviewed') return 'Refund reviewed';
  if (normalized === 'needs_review') return 'Refund review pending';
  return 'Refund review pending';
};

const getTechnicianName = (technician = {}) =>
  technician.name ||
  [technician.name_first, technician.name_last].filter(Boolean).join(' ').trim() ||
  technician.email ||
  'Technician';

const dateInputValue = (value = '') => {
  if (!value) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(String(value))) return String(value);
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value).slice(0, 10);
  return formatBusinessDateKey(date);
};

const getDeliveryStatus = (order = {}) => {
  const recorded = String(order.deliveryStatus || '').toLowerCase().replace(/[\s_-]+/g, ' ');
  if (recorded === 'completed' || recorded === 'delivered') return 'Delivered';
  if (recorded === 'out for delivery' || recorded === 'dispatched') return 'Out for delivery';
  if (recorded === 'cancelled') return 'Cancelled';
  if (recorded === 'failed installation') return 'Failed to Install';
  if (recorded === 'for rescheduling') return 'For Rescheduling';
  if (recorded === 'pending') return 'Preparing for dispatch';
  if (recorded) return recorded.replace(/\b\w/g, (letter) => letter.toUpperCase());
  if (order.workflowStatus === 'complete') return 'Completed';
  if (order.workflowStatus === 'to_install') return 'Delivered / installation pending';
  if (order.workflowStatus === 'to_dispatch') return 'To Dispatch';
  if (order.workflowStatus === 'for_rescheduling') return 'For Rescheduling';
  if (order.workflowStatus === 'to_deliver') return 'Preparing for dispatch';
  if (order.workflowStatus === 'to_pay') return 'Awaiting payment';
  return order.workflowLabel || 'Not recorded';
};

const getPaymentStatus = (order = {}) => {
  const method = String(order.paymentMethod || '').toLowerCase();
  const status = String(order.paymentStatus || '').toLowerCase();
  const isCod = method === 'cod' || method.includes('cash on delivery');
  if (isCod) {
    return order.codCollection?.collectedAt ? 'Paid on delivery' : 'Payment due on delivery';
  }
  if (order.paymongo?.paidAt || order.xendit?.paidAt || order.receipt?.paymentStatus === 'paid' || status === 'paid' || status === 'verified') return 'Paid online';
  if (status === 'failed') return 'Payment failed';
  if (status === 'refunded') return 'Refunded';
  if (status === 'pending' || !status) return 'Payment pending';
  return status.replace(/[\s_-]+/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
};

const getInstallationStatus = (order = {}, task = null) => {
  if (task?.status) {
    const status = String(task.status).replace(/[\s_-]+/g, ' ');
    return status.replace(/\b\w/g, (letter) => letter.toUpperCase());
  }
  if (order.workflowStatus === 'complete') return 'Completed';
  if (order.workflowStatus === 'to_install') return 'Awaiting technician';
  if (order.workflowStatus === 'to_dispatch') return 'To Dispatch';
  if (order.workflowStatus === 'for_rescheduling') return 'For Rescheduling';
  return 'Not started';
};

const getPaymentMethodLabel = (order = {}) => {
  const method = String(order.paymentMethod || '').toLowerCase();
  if (method === 'cod' || method.includes('cash on delivery')) return 'Cash on Delivery';
  if (method === 'gcash') return 'GCash';
  if (method.includes('credit') || method.includes('card')) return 'Card';
  return order.paymentMethod || 'Not recorded';
};

const AdminOrders = ({ embedded = false }) => {
  const { user, currentLanguage } = useUser();
  const t = (value) => translateText(value, currentLanguage);
  const navigate = useNavigate();
  const location = useLocation();
  const recordId = new URLSearchParams(location.search).get('recordId');
  const [orders, setOrders] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [technicians, setTechnicians] = useState([]);
  const [fulfillmentForms, setFulfillmentForms] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [processingId, setProcessingId] = useState('');
  const [taskDetailsById, setTaskDetailsById] = useState({});
  const [proofLoadingId, setProofLoadingId] = useState('');
  const [orderViewFilter, setOrderViewFilter] = useState('all');
  const [orderSearch, setOrderSearch] = useState('');
  const [workflowFilter, setWorkflowFilter] = useState('all');
  const [paymentFilter, setPaymentFilter] = useState('all');
  const [branchFilter, setBranchFilter] = useState('all');
  const [dateFilter, setDateFilter] = useState('all');
  const [orderPage, setOrderPage] = useState(1);
  const [lastSyncedAt, setLastSyncedAt] = useState(null);
  const orderLoadInFlightRef = useRef(null);
  const skipNextFilterPageResetRef = useRef(false);

  const loadOrders = useCallback(async (options = {}) => {
    const { background = false, fresh = false } = options;
    if (orderLoadInFlightRef.current && !fresh) return;
    const request = {};
    orderLoadInFlightRef.current = request;
    const isCurrent = () => orderLoadInFlightRef.current === request;
    setError('');
    if (!background) setLoading(true);
    let shownOrders;
    let shownTasks;
    const showOrders = ([ordersResponse, tasksResponse], loadedAt = Date.now()) => {
      if (!isCurrent() || (shownOrders === ordersResponse && shownTasks === tasksResponse)) return;
      shownOrders = ordersResponse;
      shownTasks = tasksResponse;
      setOrders(ordersResponse.orders || []);
      setTasks(tasksResponse.tasks || []);
      setLastSyncedAt(new Date(loadedAt));
      setLoading(false);
    };
    try {
      showOrders(await loadPageRequests(['/orders', '/tasks?limit=75'], {
        fresh,
        silentConnection: background,
        onCached: showOrders,
        fallbacks: { '/tasks?limit=75': { tasks: [] } },
      }));
      if (!isCurrent()) return;
      apiRequest('/users?role=technician', { silentConnection: true, fresh })
        .then((usersResponse) => setTechnicians(usersResponse.users || []))
        .catch(() => setTechnicians([]));
    } catch (e) {
      if (!isCurrent()) return;
      if ([401, 403].includes(e.status)) {
        setOrders([]);
        setTasks([]);
      }
      setError(e.message || 'Failed to load orders.');
    } finally {
      if (isCurrent()) {
        setLoading(false);
        orderLoadInFlightRef.current = null;
      }
    }
  }, []);

  const loadTaskProof = async (task) => {
    const taskId = task?.id || task?._id || task?.taskCode;
    if (!taskId || taskDetailsById[String(taskId)]) return;
    setProofLoadingId(String(taskId));
    try {
      const result = await apiRequest(`/tasks/${encodeURIComponent(taskId)}`);
      const detailedTask = result.task || result;
      setTaskDetailsById((current) => ({ ...current, [String(taskId)]: detailedTask }));
    } catch (loadError) {
      setError(loadError.message || 'Unable to load installation photos.');
    } finally {
      setProofLoadingId('');
    }
  };

  useEffect(() => {
    loadOrders();
    const refreshWhenVisible = () => {
      if (document.visibilityState === 'visible') loadOrders({ background: true });
    };
    const refreshId = window.setInterval(refreshWhenVisible, 60000);
    window.addEventListener('focus', refreshWhenVisible);
    document.addEventListener('visibilitychange', refreshWhenVisible);
    return () => {
      orderLoadInFlightRef.current = null;
      window.clearInterval(refreshId);
      window.removeEventListener('focus', refreshWhenVisible);
      document.removeEventListener('visibilitychange', refreshWhenVisible);
    };
  }, [loadOrders]);

  const queueOrders = useMemo(() => {
    if (orderViewFilter === 'refund_review') {
      return orders.filter((order) => order.refundReview?.required && order.refundReview.status !== 'completed');
    }
    if (orderViewFilter === 'cancel_requests') {
      return orders.filter((order) => order.cancellationRequest?.requested);
    }
    return orders;
  }, [orders, orderViewFilter]);
  const branchOptions = useMemo(() => collectOrderBranches(orders), [orders]);
  const pendingOrders = useMemo(
    () => filterCustomerOrders(queueOrders, {
      search: orderSearch,
      workflow: workflowFilter,
      payment: paymentFilter,
      branch: branchFilter,
      dateRange: dateFilter,
    }),
    [branchFilter, dateFilter, orderSearch, paymentFilter, queueOrders, workflowFilter],
  );
  const activeFilterCount = countActiveOrderFilters({
    search: orderSearch,
    workflow: workflowFilter,
    payment: paymentFilter,
    branch: branchFilter,
    dateRange: dateFilter,
    queue: orderViewFilter,
  });
  const refundReviewCount = useMemo(
    () => orders.filter((order) => order.refundReview?.required && order.refundReview.status !== 'completed').length,
    [orders],
  );
  const cancelRequestCount = useMemo(
    () => orders.filter((order) => order.cancellationRequest?.requested).length,
    [orders],
  );
  const totalOrderPages = Math.max(1, Math.ceil(pendingOrders.length / ORDER_PAGE_SIZE));
  const paginatedOrders = useMemo(
    () => pendingOrders.slice((orderPage - 1) * ORDER_PAGE_SIZE, orderPage * ORDER_PAGE_SIZE),
    [orderPage, pendingOrders],
  );

  useEffect(() => {
    if (!recordId || loading) return;
    const index = orders.findIndex((order) => String(order.id || order._id) === recordId || String(order.orderCode) === recordId);
    if (index < 0) { setError('This order is no longer available in your authorized order list.'); return; }
    skipNextFilterPageResetRef.current = activeFilterCount > 0;
    setOrderViewFilter('all');
    setOrderSearch('');
    setWorkflowFilter('all');
    setPaymentFilter('all');
    setBranchFilter('all');
    setDateFilter('all');
    setOrderPage(Math.floor(index / ORDER_PAGE_SIZE) + 1);
    window.setTimeout(() => document.getElementById(`admin-order-${recordId}`)?.scrollIntoView({ block: 'center' }), 0);
  }, [recordId, orders, loading]);

  useEffect(() => {
    if (skipNextFilterPageResetRef.current) {
      skipNextFilterPageResetRef.current = false;
      return;
    }
    setOrderPage(1);
  }, [branchFilter, dateFilter, orderSearch, orderViewFilter, paymentFilter, workflowFilter]);

  useEffect(() => {
    if (orderPage > totalOrderPages) setOrderPage(totalOrderPages);
  }, [orderPage, totalOrderPages]);

  useEffect(() => {
    if (branchFilter !== 'all' && !branchOptions.includes(branchFilter)) setBranchFilter('all');
  }, [branchFilter, branchOptions]);

  const tasksByOrder = useMemo(() => {
    const map = {};
    tasks.forEach((task) => {
      const keys = [task.orderId, task.orderCode].map((value) => String(value || '').trim()).filter(Boolean);
      keys.forEach((key) => {
        map[key] = task;
      });
    });
    return map;
  }, [tasks]);

  const getSavedTechnicianId = (order) => {
    const linkedTask = tasksByOrder[String(order.id || '').trim()] || tasksByOrder[String(order.orderCode || '').trim()];
    if (linkedTask?.assignedTechnicianId) return String(linkedTask.assignedTechnicianId);
    const savedName = String(order.assignedTechnician || '').trim().toLowerCase();
    return String(technicians.find((technician) => getTechnicianName(technician).toLowerCase() === savedName)?.id || '');
  };

  const updateFulfillmentForm = (order, patch) => {
    const key = String(order.id || order.orderCode || '');
    const savedDate = dateInputValue(order.installationDate || order.estimatedArrival || order.estimatedDelivery);
    const synchronizedPatch = Object.prototype.hasOwnProperty.call(patch, 'installationDate')
      ? { ...patch, estimatedArrival: patch.installationDate }
      : patch;
    setFulfillmentForms((current) => ({
      ...current,
      [key]: {
        assignedTechnicianId: getSavedTechnicianId(order),
        estimatedArrival: savedDate,
        installationDate: savedDate,
        timeSlot: order.installationTimeSlot || '',
        cancellationReason: '',
        ...(current[key] || {}),
        ...synchronizedPatch,
      },
    }));
  };

  const getFulfillmentForm = (order) => {
    const key = String(order.id || order.orderCode || '');
    const savedDate = dateInputValue(order.installationDate || order.estimatedArrival || order.estimatedDelivery);
    return fulfillmentForms[key] || {
      assignedTechnicianId: getSavedTechnicianId(order),
      estimatedArrival: savedDate,
      installationDate: savedDate,
      timeSlot: order.installationTimeSlot || '',
      cancellationReason: '',
    };
  };

  const getOrderTechnicians = (order) => {
    const branch = String(order.stockSourceBranch || order.customerBranch || '').trim();
    if (!branch) return technicians;
    return technicians.filter((technician) =>
      [technician.assignedBranch, technician.activeBranch]
        .map((value) => String(value || '').trim())
        .includes(branch),
    );
  };

  const handleProcess = async (order, actionOverride = '') => {
    const config = actionOverride
      ? { action: actionOverride }
      : getOrderAction(order);
    if (!config) return;
    const processingKey = `${order.id}:${config.action}`;
    const form = getFulfillmentForm(order);
    if (config.action === 'dispatch' && !form.assignedTechnicianId) {
      alert('Select a technician before marking this order dispatched. Dispatch creates the assigned technician work order.');
      return;
    }
    if (config.action === 'dispatch' && (!form.installationDate || !form.timeSlot)) {
      alert(t('Choose an installation date and time slot before dispatching this order.'));
      return;
    }
    if (['approve', 'dispatch'].includes(config.action) && form.installationDate) {
      const dateError = getWorkOrderDateSelectionError(form.installationDate);
      if (dateError) { alert(t(dateError)); return; }
    }
    const technician = technicians.find((item) => String(item.id) === String(form.assignedTechnicianId));
    if (config.action === 'cancel' && !form.cancellationReason.trim()) {
      const ok = await confirmDialog({
        title: 'Cancel Without a Note?',
        message: 'Cancel this order without recording a cancellation reason?',
        confirmText: 'Cancel Order',
        destructive: true,
      });
      if (!ok) return;
    }
    setProcessingId(processingKey);
    try {
      await apiRequest(`/orders/${order.id}/process`, {
        method: 'PATCH',
        body: JSON.stringify({
          action: config.action,
          assignedTechnicianId: form.assignedTechnicianId,
          assignedTechnicianName: technician ? getTechnicianName(technician) : '',
          estimatedArrival: form.estimatedArrival,
          installationDate: form.installationDate,
          timeSlot: form.timeSlot,
          cancellationReason: form.cancellationReason,
        })
      });
      appendAuditLog({
        user: user?.email || user?.name || 'admin',
        action: 'change_order_status',
        details: `Order ${order.orderCode || order.id}: ${order.workflowStatus} -> ${config.action}`,
      });
      await loadOrders({ fresh: true });
    } catch (e) {
      alert(t(e.message || 'Unable to process order.'));
    } finally {
      setProcessingId('');
    }
  };

  const handleVerifyPaymongo = async (order) => {
    if (!order?.id) return;
    const processingKey = `${order.id}:verify-paymongo`;
    setProcessingId(processingKey);
    try {
      await apiRequest(`/orders/${order.id}/payment/verify`, {
        method: 'POST',
      });
      await loadOrders({ fresh: true });
    } catch (e) {
      alert(e.message || 'Unable to verify online payment.');
    } finally {
      setProcessingId('');
    }
  };

  const handleRecovery = async (order, action) => {
    if (!order?.id) return;
    const actionLabels = {
      assign_technician: 'assign and sync the technician work order',
      recreate_task: hasDispatchStarted(order) && ['to_dispatch', 'to_install'].includes(order.workflowStatus)
        ? 'activate and synchronize the dispatched technician work order'
        : 'repair the technician task',
      sync_installed_units: 'sync installed customer units',
    };
    const label = actionLabels[action] || 'run recovery';
    const ok = await confirmDialog({
      title: 'Run Recovery Action?',
      message: `Run ${label} for ${order.orderCode || order.id}?`,
      confirmText: 'Run Recovery',
    });
    if (!ok) return;

    const processingKey = `${order.id}:recovery-${action}`;
    const form = getFulfillmentForm(order);
    if (['assign_technician', 'recreate_task'].includes(action) && form.installationDate) {
      const dateError = getWorkOrderDateSelectionError(form.installationDate);
      if (dateError) { alert(t(dateError)); return; }
    }
    const technician = technicians.find((item) => String(item.id) === String(form.assignedTechnicianId));
    setProcessingId(processingKey);
    try {
      const result = await apiRequest(`/orders/${order.id}/recovery`, {
        method: 'PATCH',
        body: JSON.stringify({
          action,
          assignedTechnicianId: form.assignedTechnicianId,
          assignedTechnicianName: technician ? getTechnicianName(technician) : '',
          estimatedArrival: form.estimatedArrival,
          installationDate: form.installationDate,
          timeSlot: form.timeSlot,
        }),
      });
      alert(result.message || 'Recovery action completed.');
      await loadOrders({ fresh: true });
    } catch (e) {
      alert(e.message || 'Unable to run order recovery.');
    } finally {
      setProcessingId('');
    }
  };

  const handleAssignment = async (order) => {
    const form = getFulfillmentForm(order);
    if (!form.assignedTechnicianId) {
      alert('Select a technician before saving this assignment.');
      return;
    }
    await handleRecovery(order, 'assign_technician');
  };

  const handleRefundReview = async (order, status) => {
    if (!order?.id) return;
    const processingKey = `${order.id}:refund-${status}`;
    const label = refundStatusLabel(status).toLowerCase();
    const ok = await confirmDialog({
      title: 'Update Refund Review?',
      message: `Mark ${order.orderCode || order.id} as ${label}?`,
      confirmText: 'Update Status',
      destructive: status === 'rejected',
    });
    if (!ok) return;

    setProcessingId(processingKey);
    try {
      await apiRequest(`/orders/${order.id}/refund-review`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      appendAuditLog({
        user: user?.email || user?.name || 'admin',
        action: 'refund_review',
        details: `Order ${order.orderCode || order.id}: ${label}`,
      });
      await loadOrders({ fresh: true });
    } catch (e) {
      alert(e.message || 'Unable to update refund review.');
    } finally {
      setProcessingId('');
    }
  };

  const clearOrderFilters = () => {
    setOrderViewFilter('all');
    setOrderSearch('');
    setWorkflowFilter('all');
    setPaymentFilter('all');
    setBranchFilter('all');
    setDateFilter('all');
  };

  return (
    <AdminLayout title={t('Customer Orders')} subtitle={t('Review and process customer checkout requests')} embedded={embedded}>
      <div className="admin-orders-page">
        {loading ? <LoadingSkeleton label={t('Loading orders...')} /> : null}
        {error ? <p className="admin-orders-error">{t(error)}</p> : null}
        {!loading ? (
          <div className="admin-orders-filter-panel">
            <div className="admin-orders-filter-heading">
              <div>
                <strong>{t('Find customer orders')}</strong>
                <span>{t('Search and narrow the list before processing an order.')}</span>
              </div>
              <button type="button" onClick={() => loadOrders({ fresh: true })} className="admin-orders-refresh">
                {t('Refresh')}{lastSyncedAt ? ` · ${lastSyncedAt.toLocaleTimeString()}` : ''}
              </button>
            </div>

            <div className="admin-orders-filter-grid">
              <label className="admin-orders-search-field">
                <span>{t('Search orders')}</span>
                <input
                  maxLength={160}
                  type="search"
                  value={orderSearch}
                  onChange={(event) => setOrderSearch(event.target.value)}
                  placeholder={t('Order code, customer, phone, product, or serial')}
                  autoComplete="off"
                />
              </label>
              <label>
                <span>{t('Order stage')}</span>
                <SearchableSelect value={workflowFilter} onChange={(event) => setWorkflowFilter(event.target.value)}>
                  {ORDER_WORKFLOW_OPTIONS.map((option) => <option key={option.value} value={option.value}>{t(option.label)}</option>)}
                </SearchableSelect>
              </label>
              <label>
                <span>{t('Payment')}</span>
                <SearchableSelect value={paymentFilter} onChange={(event) => setPaymentFilter(event.target.value)}>
                  {ORDER_PAYMENT_OPTIONS.map((option) => <option key={option.value} value={option.value}>{t(option.label)}</option>)}
                </SearchableSelect>
              </label>
              <label>
                <span>{t('Order date')}</span>
                <SearchableSelect value={dateFilter} onChange={(event) => setDateFilter(event.target.value)}>
                  {ORDER_DATE_OPTIONS.map((option) => <option key={option.value} value={option.value}>{t(option.label)}</option>)}
                </SearchableSelect>
              </label>
              {branchOptions.length > 1 ? (
                <label>
                  <span>{t('Stock branch')}</span>
                  <SearchableSelect value={branchFilter} onChange={(event) => setBranchFilter(event.target.value)}>
                    <option value="all">{t('All branches')}</option>
                    {branchOptions.map((branch) => <option key={branch} value={branch}>{branch}</option>)}
                  </SearchableSelect>
                </label>
              ) : null}
            </div>

            <div className="admin-orders-filterbar" role="group" aria-label={t('Order work queues')}>
              <b>{t('Quick views')}</b>
              <button
                type="button"
                className={orderViewFilter === 'all' ? 'active' : ''}
                onClick={() => setOrderViewFilter('all')}
              >
                {t('All Orders')} <span>{orders.length}</span>
              </button>
              <button
                type="button"
                className={orderViewFilter === 'refund_review' ? 'active' : ''}
                onClick={() => setOrderViewFilter('refund_review')}
              >
                {t('Refund Review')} <span>{refundReviewCount}</span>
              </button>
              <button
                type="button"
                className={orderViewFilter === 'cancel_requests' ? 'active' : ''}
                onClick={() => setOrderViewFilter('cancel_requests')}
              >
                {t('Cancel Requests')} <span>{cancelRequestCount}</span>
              </button>
            </div>

            <div className="admin-orders-filter-summary" aria-live="polite">
              <span>{pendingOrders.length} {t('matching')} {t(pendingOrders.length === 1 ? 'order' : 'orders')}{activeFilterCount ? ` · ${activeFilterCount} ${t('active')} ${t(activeFilterCount === 1 ? 'filter' : 'filters')}` : ''}</span>
              <button type="button" onClick={clearOrderFilters} disabled={activeFilterCount === 0}>{t('Clear filters')}</button>
            </div>
          </div>
        ) : null}
        {!loading && pendingOrders.length === 0 ? (
          <p className="admin-orders-empty">{t(activeFilterCount ? 'No orders match the selected filters.' : 'No customer orders.')}</p>
        ) : null}
        <div className="admin-orders-list">
          {paginatedOrders.map((order) => {
            const actionConfig = getOrderAction(order);
            const canCancel = canCancelOrder(order);
            const isPaymongoPending =
              ['paymongo', 'xendit'].includes(String(order.paymentProvider || '').toLowerCase()) &&
              String(order.paymentStatus || '').toLowerCase() !== 'paid' &&
              order.workflowStatus === 'to_pay';
            const linkedTask = tasksByOrder[String(order.id || '').trim()] || tasksByOrder[String(order.orderCode || '').trim()];
            const taskDetailKey = linkedTask?.id || linkedTask?._id || linkedTask?.taskCode;
            const loadedTaskDetail = taskDetailsById[String(taskDetailKey || '')];
            const detailedTask = loadedTaskDetail || linkedTask;
            const awaitingVisitFollowUp = Boolean(detailedTask?.visitAttempt?.awaitingAdmin || detailedTask?.payload?.visitAttempt?.awaitingAdmin);
            const proof = detailedTask?.proof || linkedTask?.proof || {};
            const ampRecords = Object.values(detailedTask?.ampRegistrations || linkedTask?.ampRegistrations || {})
              .filter((registration) => registration?.status === 'registered');
            const hasInstallationPhoto = Boolean(
              proof?.hasAfterPhotos ||
              Number(proof?.afterPhotoCount || 0) > 0 ||
              (proof?.afterPhotos || []).some((photo) => photo?.uri),
            );
            const hasCustomerSignoff = Boolean(proof?.customerSignature?.name || detailedTask?.customerSignatureName);
            const hasTechnicianSummary = Boolean(detailedTask?.findings || detailedTask?.resolution);
            const taskCompleted = String(linkedTask?.status || '').toLowerCase() === 'completed';
            const registrationComplete = Boolean(detailedTask?.registrationProgress?.isComplete);
            const hasProof = taskCompleted && registrationComplete && hasInstallationPhoto && hasCustomerSignoff && hasTechnicianSummary;
            // Task list responses intentionally omit base64 proof media. A completed
            // installation must still expose its proof panel so Admin and Super Admin
            // can request the full task record on demand.
            const hasAnyInstallationEvidence = Boolean(
              taskCompleted || proof?.submittedAt || hasInstallationPhoto || hasCustomerSignoff || ampRecords.length,
            );
            const embeddedProofPhotos = [...(proof?.beforePhotos || []), ...(proof?.afterPhotos || [])]
              .filter((photo) => photo?.uri);
            const canLoadTechnicianProof = Boolean(linkedTask && taskDetailKey && !loadedTaskDetail && embeddedProofPhotos.length === 0);
            const isWaitingTechnician =
              order.workflowStatus === 'to_install' &&
              actionConfig?.action === 'complete' &&
              (!taskCompleted || !hasProof);
            const canRepairTask = ['to_deliver', 'to_dispatch', 'to_install', 'for_rescheduling', 'complete'].includes(order.workflowStatus);
            const needsTaskActivation = needsDispatchedTaskRepair(order, linkedTask);
            const canSyncInstalledUnits = taskCompleted || order.workflowStatus === 'complete';
            const paymentStatus = getPaymentStatus(order);
            const deliveryStatus = getDeliveryStatus(order);
            const installationStatus = getInstallationStatus(order, linkedTask);
            return (
              <article key={order.id} id={`admin-order-${order.id}`} className="admin-order-card">
                <div className="admin-order-row">
                  <h3>{order.orderCode}</h3>
                  <span className={`admin-order-status status-${order.workflowStatus}`}>{t(order.workflowLabel)}</span>
                </div>
                <p className="admin-order-meta">
                  {t('Customer:')} {order.customerName || 'N/A'} | {t('Branch:')} {order.customerBranch || order.stockSourceBranch || 'N/A'}
                </p>
                <p className="admin-order-meta">{t('Placed:')} {formatDateTime(order.createdAt)}</p>
                <p className="admin-order-meta">
                  {t('Delivery:')} {formatDeliveryAddress(order.address) || t('No delivery address')}
                </p>
                {order.address?.phone ? (
                  <p className="admin-order-meta">{t('Contact:')} {order.address.phone}</p>
                ) : null}
                <p className="admin-order-meta">
                  {t('Amount:')} PHP {Number(order.totalAmount || 0).toLocaleString()} | {t('Payment:')} {t(getPaymentMethodLabel(order))}
                  {['paymongo', 'xendit'].includes(String(order.paymentProvider || '').toLowerCase()) ? ` | ${t('Online status:')} ${t(getPaymentStatus(order))}` : ''}
                </p>
                <div className="admin-order-workflow-summary" aria-label={t('Order service workflow')}>
                  <span><b>{t('Payment')}</b>{t(paymentStatus)}</span>
                  <span><b>{t('Delivery')}</b>{t(deliveryStatus)}</span>
                  <span><b>{t('Technician')}</b>{order.assignedTechnician || linkedTask?.assignedTechnicianName || t('Unassigned')}</span>
                  <span><b>{t('Installation / service')}</b>{t(installationStatus)}</span>
                </div>
                {(order.assignedTechnician || linkedTask?.assignedTechnicianName || order.estimatedArrival || order.installationDate) ? (
                  <p className="admin-order-meta">
                    {t('Fulfillment:')} {order.assignedTechnician || linkedTask?.assignedTechnicianName || t('Unassigned')}
                    {order.estimatedArrival ? ` | ${t('Delivery')} ${dateInputValue(order.estimatedArrival)}` : ''}
                    {order.installationDate ? ` | ${t('Install')} ${dateInputValue(order.installationDate)}` : ''}
                    {order.installationTimeSlot ? ` | ${order.installationTimeSlot}` : ''}
                  </p>
                ) : null}
                {order.refundReview?.required ? (
                  <div className={`admin-order-refund-note refund-${order.refundReview.status || 'needs_review'}`}>
                    <strong>{t(refundStatusLabel(order.refundReview.status))}</strong>
                    <span>{order.refundReview.reason || t('Manual online payment refund review required.')}</span>
                    {order.refundReview.reviewedAt ? (
                      <small>{t('Reviewed by')} {order.refundReview.reviewedByName || 'Admin'} {t('on')} {formatDateTime(order.refundReview.reviewedAt)}</small>
                    ) : null}
                    {order.refundReview.completedAt ? (
                      <small>{t('Completed by')} {order.refundReview.completedByName || 'Admin'} {t('on')} {formatDateTime(order.refundReview.completedAt)}</small>
                    ) : null}
                  </div>
                ) : null}
                {order.cancellationRequest?.requested ? (
                  <div className={`admin-order-cancel-request request-${order.cancellationRequest.status || 'requested'}`}>
                    <strong>
                      {t(order.cancellationRequest.status === 'approved'
                        ? 'Cancellation approved'
                        : 'Cancellation requested')}
                    </strong>
                    <span>{order.cancellationRequest.reason || order.cancellationReason || t('Customer requested cancellation.')}</span>
                    <small>
                      {t('Requested by')} {order.cancellationRequest.requestedByName || order.customerName || t('Customer')}
                      {order.cancellationRequest.requestedAt ? ` ${t('on')} ${formatDateTime(order.cancellationRequest.requestedAt)}` : ''}
                    </small>
                  </div>
                ) : null}
                {!awaitingVisitFollowUp && ['to_pay', 'to_deliver', 'to_dispatch', 'to_install', 'for_rescheduling'].includes(order.workflowStatus) ? (
                  <div className="admin-order-fulfillment">
                    <label>
                      {t('Technician')}
                      <SearchableSelect
                        value={getFulfillmentForm(order).assignedTechnicianId}
                        onChange={(event) => updateFulfillmentForm(order, { assignedTechnicianId: event.target.value })}
                      >
                        <option value="">{t('Auto / unassigned')}</option>
                        {getOrderTechnicians(order).map((technician) => (
                          <option key={technician.id} value={technician.id}>
                            {getTechnicianName(technician)}
                            {technician.assignedBranch ? ` - ${technician.assignedBranch}` : ''}
                          </option>
                        ))}
                      </SearchableSelect>
                    </label>
                    <label>
                      {t('Installation & delivery date')}
                      <input
                        type="date"
                        {...getWorkOrderDateWindow()}
                        value={getFulfillmentForm(order).installationDate}
                        onChange={(event) => updateFulfillmentForm(order, { installationDate: event.target.value })}
                      />
                      <small>{t('Delivery automatically uses this same confirmed date.')}</small>
                    </label>
                    <label>
                      {t('Time Slot')}
                      <SearchableSelect
                        value={getFulfillmentForm(order).timeSlot}
                        onChange={(event) => updateFulfillmentForm(order, { timeSlot: event.target.value })}
                      >
                        <option value="">{t('Select time slot')}</option>
                        {TIME_SLOT_OPTIONS.map((slot) => (
                          <option key={slot} value={slot}>{slot}</option>
                        ))}
                      </SearchableSelect>
                    </label>
                    <button
                      type="button"
                      className="admin-process-btn admin-assign-technician-btn"
                      onClick={() => handleAssignment(order)}
                      disabled={!getFulfillmentForm(order).assignedTechnicianId || processingId === `${order.id}:recovery-assign_technician`}
                    >
                      {t(processingId === `${order.id}:recovery-assign_technician`
                        ? 'Assigning...'
                        : linkedTask?.assignedTechnicianId
                          ? 'Update Technician & Work Order'
                          : 'Assign Technician & Create Work Order')}
                    </button>
                  </div>
                ) : null}
                <div className="admin-order-items">
                  {(order.items || []).map((item, idx) => {
                    const units = getOrderItemUnits(item, order);

                    return (
                      <div className="admin-order-item" key={`${order.id}-${idx}`}>
                        <div className="admin-order-item-summary">
                          <strong>{item.name}</strong>
                          <span>x{item.quantity}</span>
                        </div>
                        <div className="admin-order-item-horsepower">{t('Horsepower:')} {t(formatHorsepower(item))}</div>

                        {units.length > 0 ? (
                          <div className="admin-order-unit-grid">
                            {units.map((unit, serialIdx) => {
                              const qrValue = getInventoryQrValue(unit.serialNumber, unit.qrCode);
                              const qrPayload = getInventoryQrPayload(unit.serialNumber, unit.qrCode);
                              const unitKey = unit.serialNumber || unit.qrCode;

                              return (
                                <div
                                  className="admin-order-unit-card"
                                  key={`${order.id}-${idx}-${unitKey}-${serialIdx}`}
                                >
                                  <div className="admin-order-unit-qr" aria-label={`${t('QR code for serial number')} ${unit.serialNumber || serialIdx + 1}`}>
                                    {qrValue ? (
                                      <QRCodeCanvas
                                        value={qrValue}
                                        size={96}
                                        level="M"
                                        includeMargin
                                      />
                                    ) : (
                                      <span>{t('No QR')}</span>
                                    )}
                                  </div>
                                  <div className="admin-order-unit-details">
                                    <span>{t('Inventory QR - Unit')} {serialIdx + 1}</span>
                                    <small>{t('Scan in the Cold Air mobile app')}</small>
                                    <code>{unit.serialNumber || `${t('Order unit')} ${serialIdx + 1}`}</code>
                                    {unit.productSku ? <small>SKU: {unit.productSku}</small> : null}
                                    {unit.branch ? <small>{t('Branch:')} {unit.branch}</small> : null}
                                    {unit.status ? <small>{t('Status:')} {t(unit.status)}</small> : null}
                                    {qrPayload ? <small>{t('Payload:')} {qrPayload}</small> : null}
                                    {unit.isOrderUnitFallback ? <small>{t('Order-unit QR shown until serial syncs')}</small> : null}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        ) : (
                          <p className="admin-order-no-serials">{t('No serial numbers assigned yet.')}</p>
                        )}
                      </div>
                    );
                  })}
                </div>
                {hasAnyInstallationEvidence ? (
                  <div className="admin-order-proof">
                    <strong>{t('Proof of Installation')}</strong>
                    <span>{t('Technician:')} {proof.technicianName || detailedTask.assignedTechnicianName || t('Technician')}</span>
                    <span>{t('Submitted:')} {formatDateTime(proof.submittedAt || detailedTask.proofSubmittedAt)}</span>
                    {detailedTask?.findings ? <span>{t('Work completed:')} {detailedTask.findings}</span> : null}
                    {detailedTask?.afterCondition ? <span>{t('Final condition:')} {detailedTask.afterCondition}</span> : null}
                    {ampRecords.length ? (
                      <div className="admin-order-amp-records">
                        <strong>{t('AMP registration record')}</strong>
                        {ampRecords.map((registration) => (
                          <div className="admin-order-amp-record" key={registration.serialNumber}>
                            <b>{registration.serialNumber}</b>
                            <span>
                              {t('Room size:')} {registration.ampParameters?.roomSizeSqm ? `${registration.ampParameters.roomSizeSqm} m²` : t('Not recorded')} · {t('Condition:')} {t(registration.ampParameters?.conditionRating || 'good')}
                            </span>
                            {registration.ampParameters?.notes ? <small>{registration.ampParameters.notes}</small> : null}
                          </div>
                        ))}
                      </div>
                    ) : null}
                    <div className="admin-order-proof-photos">
                      {(proof.beforePhotos || []).slice(0, 1).map((photo, index) => (
                        <a key={`before-${index}`} href={photo.uri} target="_blank" rel="noreferrer">
                          <img src={photo.uri} alt={photo.label || t('Before service')} />
                          <span>{photo.label || t('Before')}</span>
                        </a>
                      ))}
                      {(proof.afterPhotos || []).slice(0, 1).map((photo, index) => (
                        <a key={`after-${index}`} href={photo.uri} target="_blank" rel="noreferrer">
                          <img src={photo.uri} alt={photo.label || t('After service')} />
                          <span>{photo.label || t('After')}</span>
                        </a>
                      ))}
                    </div>
                    {canLoadTechnicianProof ? (
                      <button
                        type="button"
                        className="admin-process-btn admin-proof-load-btn"
                        onClick={() => loadTaskProof(linkedTask)}
                        disabled={proofLoadingId === String(taskDetailKey || '')}
                      >
                        {t(proofLoadingId === String(taskDetailKey || '') ? 'Loading picture...' : 'View technician proof picture')}
                      </button>
                    ) : null}
                    {loadedTaskDetail && embeddedProofPhotos.length === 0 ? (
                      <span className="admin-order-no-serials">{t('No technician proof picture was saved for this work order.')}</span>
                    ) : null}
                  </div>
                ) : null}
                <VisitFollowUpPanel task={linkedTask ? { ...detailedTask, ...linkedTask } : detailedTask} onUpdated={() => { setTaskDetailsById({}); return loadOrders({ fresh: true }); }} />
                {needsTaskActivation ? (
                  <p className="admin-order-recovery-note" role="alert">
                    {t('The order is dispatched, but its technician work order is not active. Use Activate Work Order below to synchronize it before field work.')}
                  </p>
                ) : null}
                {isWaitingTechnician ? (
                  <p className="admin-order-recovery-note">
                    {t('Waiting for the technician to complete installation registration and submit all required proof.')}
                  </p>
                ) : null}
                {actionConfig || order.receipt?.receiptNumber || order.refundReview?.required || canRepairTask ? (
                  <div className="admin-order-actions">
                    {actionConfig ? (
                      <>
                        <button
                          type="button"
                          className="admin-process-btn"
                          onClick={() => handleProcess(order)}
                          disabled={isPaymongoPending || isWaitingTechnician || (actionConfig.action === 'dispatch' && !getFulfillmentForm(order).assignedTechnicianId) || processingId === `${order.id}:${actionConfig.action}`}
                        >
                          {t(isPaymongoPending
                            ? 'Waiting for payment confirmation'
                            : isWaitingTechnician
                              ? 'Waiting Technician'
                              : processingId === `${order.id}:${actionConfig.action}`
                                ? 'Processing...'
                                : actionConfig.label)}
                        </button>
                        {canCancel ? (
                          <>
                            <input
                              maxLength={500}
                              className="admin-cancel-reason"
                              type="text"
                              placeholder={t('Cancellation note')}
                              value={getFulfillmentForm(order).cancellationReason}
                              onChange={(event) => updateFulfillmentForm(order, { cancellationReason: event.target.value })}
                            />
                            <button
                              type="button"
                              className="admin-cancel-btn"
                              onClick={() => handleProcess(order, 'cancel')}
                              disabled={processingId === `${order.id}:cancel`}
                            >
                              {t(processingId === `${order.id}:cancel` ? 'Cancelling...' : 'Cancel Order')}
                            </button>
                          </>
                        ) : null}
                        {isPaymongoPending ? (
                          <button
                            type="button"
                            className="admin-process-btn"
                            onClick={() => handleVerifyPaymongo(order)}
                            disabled={processingId === `${order.id}:verify-paymongo`}
                          >
                            {t(processingId === `${order.id}:verify-paymongo` ? 'Verifying...' : 'Verify online payment')}
                          </button>
                        ) : null}
                      </>
                    ) : null}
                    {canRepairTask ? (
                      <button
                        type="button"
                        className="admin-recovery-btn"
                        onClick={() => handleRecovery(order, 'recreate_task')}
                        disabled={processingId === `${order.id}:recovery-recreate_task`}
                      >
                        {t(processingId === `${order.id}:recovery-recreate_task`
                          ? 'Repairing...'
                          : needsTaskActivation ? 'Activate Work Order' : 'Repair Task')}
                      </button>
                    ) : null}
                    {canSyncInstalledUnits ? (
                      <button
                        type="button"
                        className="admin-recovery-sync-btn"
                        onClick={() => handleRecovery(order, 'sync_installed_units')}
                        disabled={processingId === `${order.id}:recovery-sync_installed_units`}
                      >
                        {t(processingId === `${order.id}:recovery-sync_installed_units` ? 'Syncing...' : 'Sync Units')}
                      </button>
                    ) : null}
                    {order.refundReview?.required && order.refundReview.status !== 'completed' ? (
                      <>
                        {order.refundReview.status !== 'reviewed' ? (
                          <button
                            type="button"
                            className="admin-refund-btn"
                            onClick={() => handleRefundReview(order, 'reviewed')}
                            disabled={processingId === `${order.id}:refund-reviewed`}
                          >
                            {t(processingId === `${order.id}:refund-reviewed` ? 'Saving...' : 'Mark Refund Reviewed')}
                          </button>
                        ) : null}
                        <button
                          type="button"
                          className="admin-refund-complete-btn"
                          onClick={() => handleRefundReview(order, 'completed')}
                          disabled={processingId === `${order.id}:refund-completed`}
                        >
                          {t(processingId === `${order.id}:refund-completed` ? 'Saving...' : 'Refund Completed')}
                        </button>
                      </>
                    ) : null}
                    {order.receipt?.receiptNumber ? (
                      <button
                        type="button"
                        className="admin-receipt-btn"
                        onClick={() => navigate(`/receipt/${encodeURIComponent(order.id)}`)}
                      >
                        {t('View Receipt')}
                      </button>
                    ) : null}
                  </div>
                ) : null}
              </article>
            );
          })}
        </div>
        {!loading && pendingOrders.length > 0 ? (
          <div className="admin-orders-pagination" aria-label={t('Orders pagination')}>
            <span>
              {t('Showing')} {(orderPage - 1) * ORDER_PAGE_SIZE + 1}-{Math.min(orderPage * ORDER_PAGE_SIZE, pendingOrders.length)} {t('of')} {pendingOrders.length}
            </span>
            <div>
              <button type="button" onClick={() => setOrderPage((page) => Math.max(1, page - 1))} disabled={orderPage === 1}>
                {t('Previous')}
              </button>
              <span>{t('Page')} {orderPage} {t('of')} {totalOrderPages}</span>
              <button type="button" onClick={() => setOrderPage((page) => Math.min(totalOrderPages, page + 1))} disabled={orderPage === totalOrderPages}>
                {t('Next')}
              </button>
            </div>
          </div>
        ) : null}
      </div>
    </AdminLayout>
  );
};

export default AdminOrders;
