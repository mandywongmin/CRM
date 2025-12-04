import React, { useState, useEffect, useRef } from 'react';
import { 
  Users, Scissors, CreditCard, LayoutDashboard, Plus, Search, Trash2, 
  Phone, TrendingUp, Wallet, Sparkles, Upload, Download, 
  X, History, UserCog, Bot, Copy, Loader2, Cloud, Calendar, Star, AlertTriangle
} from 'lucide-react';

// --- FIREBASE IMPORTS ---
import { initializeApp } from "firebase/app";
import { 
  getAuth, 
  signInAnonymously, 
  onAuthStateChanged
} from "firebase/auth";
import { 
  getFirestore, 
  collection, 
  addDoc, 
  updateDoc, 
  deleteDoc, 
  doc, 
  onSnapshot, 
  query 
} from "firebase/firestore";

// --- FIREBASE INITIALIZATION ---
const firebaseConfig = {
  apiKey: "AIzaSyCKkr6JzKRZQH00hNxvvjPdnYgFO8sKUP8",
  authDomain: "duoba-crm.firebaseapp.com",
  projectId: "duoba-crm",
  storageBucket: "duoba-crm.firebasestorage.app",
  messagingSenderId: "90930205862",
  appId: "1:90930205862:web:6c8b3e78b8c47f63ce1067",
  measurementId: "G-CT9G40EHYF"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

const appId = "glow-nails-live";

export default function App() {
  const apiKey = firebaseConfig.apiKey; 

  // --- STATE ---
  const [user, setUser] = useState(null);
  const [view, setView] = useState('dashboard');
  const fileInputRef = useRef(null);
  
  // Data State
  const [customers, setCustomers] = useState([]);
  const [transactions, setTransactions] = useState([]);
  const [services, setServices] = useState([]);
  const [staff, setStaff] = useState([]);
  
  const [loading, setLoading] = useState(true);

  // Modals
  const [topUpModal, setTopUpModal] = useState({ isOpen: false, customerId: null, customerName: '' });
  const [historyModal, setHistoryModal] = useState({ isOpen: false, customerId: null, customerName: '' });
  const [quickAddModal, setQuickAddModal] = useState(false);
  const [confirmModal, setConfirmModal] = useState({ isOpen: false, title: '', message: '', onConfirm: null });
  
  // Processing States (Prevents Double Clicks)
  const [isProcessing, setIsProcessing] = useState(false);

  // AI State
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiResponse, setAiResponse] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiContextCustomer, setAiContextCustomer] = useState(null);

  // View Settings
  const [customerViewMode, setCustomerViewMode] = useState('card');
  const [searchTerm, setSearchTerm] = useState('');

  // Forms
  const [topUpAmount, setTopUpAmount] = useState('');
  const [quickCustomerForm, setQuickCustomerForm] = useState({ name: '', phone: '' });
  const [phoneCheckStatus, setPhoneCheckStatus] = useState(null);
  const [newCustomer, setNewCustomer] = useState({ name: '', phone: '', tier: 'Regular', balance: 0 });
  const [newStaff, setNewStaff] = useState({ name: '', rate: '' });
  const [newServiceItem, setNewServiceItem] = useState({ name: '', price: '', unitEnabled: false });
  
  // Sales Form
  const [saleCustomer, setSaleCustomer] = useState('');
  const [selectedServices, setSelectedServices] = useState([]);
  const [saleAmount, setSaleAmount] = useState('');
  const [saleNotes, setSaleNotes] = useState('');
  const [useBalance, setUseBalance] = useState(false);
  const [remainingPaymentType, setRemainingPaymentType] = useState('Cash');

  // --- 1. AUTHENTICATION ---
  useEffect(() => {
    const initAuth = async () => {
        try { await signInAnonymously(auth); } 
        catch (e) { console.error("Auth error:", e); }
    };
    initAuth();
    const unsubscribe = onAuthStateChanged(auth, (u) => setUser(u));
    return () => unsubscribe();
  }, []);

  // --- 2. DATA SYNC ---
  useEffect(() => {
    if (!user) return;

    const createListener = (collectionName, setStateFn) => {
      const q = query(collection(db, 'artifacts', appId, 'public', 'data', collectionName));
      return onSnapshot(q, (snapshot) => {
        const data = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        data.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
        setStateFn(data);
        setLoading(false);
      });
    };

    const unsubCust = createListener('customers', setCustomers);
    const unsubTrans = createListener('transactions', setTransactions);
    const unsubServ = createListener('services', setServices);
    const unsubStaff = createListener('staff', setStaff);

    return () => { unsubCust(); unsubTrans(); unsubServ(); unsubStaff(); };
  }, [user]);

  // --- SALES CALCULATIONS ---
  useEffect(() => {
    const total = selectedServices.reduce((sum, s) => {
      const qty = s.unitEnabled ? (s.quantity || 1) : 1;
      return sum + (s.price * qty);
    }, 0);
    setSaleAmount(total > 0 ? total : '');
    
    const notes = selectedServices.map(s => {
      const qty = s.unitEnabled ? (s.quantity || 1) : 1;
      return s.unitEnabled ? `${s.name} (x${qty})` : s.name;
    }).join(', ');
    setSaleNotes(notes);
  }, [selectedServices]);

  // --- DATABASE HELPERS ---
  const addDocToCollection = async (collName, data) => {
    if (!user) return;
    await addDoc(collection(db, 'artifacts', appId, 'public', 'data', collName), {
      ...data, createdAt: Date.now() 
    });
  };

  const updateDocument = async (collName, docId, data) => {
    if (!user) return;
    await updateDoc(doc(db, 'artifacts', appId, 'public', 'data', collName, docId), data);
  };

  // Generic Delete
  const requestDelete = (collName, docId, itemName = 'this item') => {
    setConfirmModal({
        isOpen: true,
        title: 'Delete Item?',
        message: `Are you sure you want to delete ${itemName}? This cannot be undone.`,
        onConfirm: async () => {
             setIsProcessing(true);
             await deleteDoc(doc(db, 'artifacts', appId, 'public', 'data', collName, docId));
             setIsProcessing(false);
             setConfirmModal({ isOpen: false, title: '', message: '', onConfirm: null });
        }
    });
  };

  // Special Delete for Transactions (Updates Balance)
  const handleDeleteTransaction = (t) => {
    setConfirmModal({
        isOpen: true,
        title: 'Delete Transaction?',
        message: `Delete "${t.service}"? This will automatically adjust the customer's balance.`,
        onConfirm: async () => {
             setIsProcessing(true);
             
             // 1. Adjust Balance if needed
             const c = customers.find(cust => cust.id === t.customerId);
             if (c) {
                 let newBalance = c.balance || 0;
                 let shouldUpdate = false;

                 // Case A: It was a Top-up (Reverse: Subtract money)
                 if (t.service === 'Balance Top-up') {
                     newBalance -= t.amount;
                     shouldUpdate = true;
                 }
                 // Case B: Paid fully with Balance (Reverse: Refund money)
                 else if (t.type === 'Balance') {
                     newBalance += t.amount;
                     shouldUpdate = true;
                 }
                 // Case C: Split Payment (Reverse: Refund the portion taken)
                 // Looking for string pattern "Split (Bal: $50 + Cash)"
                 else if (typeof t.type === 'string' && t.type.includes('Split')) {
                     const match = t.type.match(/Bal: \$([\d.]+)/);
                     if (match && match[1]) {
                         const deduction = parseFloat(match[1]);
                         if (!isNaN(deduction)) {
                             newBalance += deduction;
                             shouldUpdate = true;
                         }
                     }
                 }

                 if (shouldUpdate) {
                     await updateDocument('customers', c.id, { balance: newBalance });
                 }
             }

             // 2. Delete the Transaction
             await deleteDoc(doc(db, 'artifacts', appId, 'public', 'data', 'transactions', t.id));
             
             setIsProcessing(false);
             setConfirmModal({ isOpen: false, title: '', message: '', onConfirm: null });
        }
    });
  };

  // --- ACTIONS ---
  const handleFileUpload = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async (event) => {
      const lines = event.target.result.split('\n');
      let count = 0;
      for (let i = 1; i < lines.length; i++) {
        const parts = lines[i].trim().split(',');
        if (parts.length >= 2 && !customers.find(c => c.phone === parts[1].trim())) {
            await addDocToCollection('customers', {
                name: parts[0].trim(), phone: parts[1].trim(), tier: 'Regular', balance: 0, joined: new Date().toISOString().split('T')[0]
            });
            count++;
        }
      }
      alert(`Imported ${count} customers.`);
    };
    reader.readAsText(file);
  };

  const handleExportSales = () => {
    const headers = ['Date', 'Customer', 'Service', 'Amount', 'Type'];
    const rows = transactions.map(t => [
        `"${new Date(t.date).toLocaleDateString()}"`, `"${t.customerName}"`, `"${t.service}"`, t.amount, t.type
    ].join(','));
    const csv = [headers.join(','), ...rows].join('\n');
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    link.download = `sales_${new Date().toISOString().split('T')[0]}.csv`;
    link.click();
  };

  const submitQuickAddCustomer = async (e) => {
    e.preventDefault();
    if (phoneCheckStatus?.status === 'exists') return alert("Phone exists");
    setIsProcessing(true);
    await addDocToCollection('customers', {
      name: quickCustomerForm.name, phone: quickCustomerForm.phone, tier: 'Regular', balance: 0, joined: new Date().toISOString().split('T')[0]
    });
    setIsProcessing(false);
    setQuickAddModal(false); setQuickCustomerForm({ name: '', phone: '' }); setPhoneCheckStatus(null);
  };

  const handlePhoneCheck = (e) => {
    const phone = e.target.value;
    setQuickCustomerForm({ ...quickCustomerForm, phone });
    if (phone.length > 4) {
      const exists = customers.find(c => c.phone.replace(/\s/g, '') === phone.replace(/\s/g, ''));
      setPhoneCheckStatus(exists ? { status: 'exists', name: exists.name } : { status: 'new' });
    } else setPhoneCheckStatus(null);
  };

  const handleAddTransaction = async (e) => {
    e.preventDefault();
    if (isProcessing) return;
    
    const amount = Number(saleAmount);
    const customer = customers.find(c => c.id === saleCustomer);
    if (!customer || !amount) return;

    setIsProcessing(true);

    let newBalance = customer.balance || 0;
    let type = remainingPaymentType;

    if (useBalance && newBalance > 0) {
      if (newBalance >= amount) {
        newBalance -= amount; type = 'Balance';
      } else {
        const deduction = newBalance;
        newBalance = 0; 
        type = `Split (Bal: $${deduction} + ${remainingPaymentType})`;
      }
    }
    
    // Items Construction
    const items = selectedServices.map(s => ({
        serviceName: s.name,
        staffId: s.staffId || 'unassigned',
        staffName: staff.find(st => st.id === s.staffId)?.name || 'Unknown',
        price: s.price * (s.unitEnabled ? (s.quantity || 1) : 1),
        commission: (s.price * (s.unitEnabled ? (s.quantity || 1) : 1) * (staff.find(st => st.id === s.staffId)?.rate || 0)) / 100
    }));

    await updateDocument('customers', customer.id, { balance: newBalance });
    await addDocToCollection('transactions', {
        customerId: customer.id, customerName: customer.name, service: saleNotes, amount, date: new Date().toISOString(), type, items
    });
    
    setIsProcessing(false);
    setSaleCustomer(''); setSelectedServices([]); setSaleAmount(''); setUseBalance(false);
    setView('dashboard');
  };

  const submitTopUp = async () => {
    if (isProcessing) return; // Prevent double click
    
    const amount = Number(topUpAmount);
    const customer = customers.find(c => c.id === topUpModal.customerId);
    if(!customer || !amount) return;

    setIsProcessing(true);

    await updateDocument('customers', customer.id, { balance: (customer.balance || 0) + amount });
    await addDocToCollection('transactions', {
        customerId: customer.id, customerName: customer.name, service: 'Balance Top-up', amount, date: new Date().toISOString(), type: 'Cash'
    });
    
    setIsProcessing(false);
    setTopUpModal({ ...topUpModal, isOpen: false }); setTopUpAmount('');
  };

  const openTopUpModal = (customer) => {
      setTopUpModal({ isOpen: true, customerId: customer.id, customerName: customer.name });
      setTopUpAmount('');
  };

  const handleCallGemini = async () => {
    setAiLoading(true); setAiResponse('');
    try {
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-09-2025:generateContent?key=${apiKey}`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contents: [{ parts: [{ text: aiPrompt }] }] })
      });
      const data = await res.json();
      setAiResponse(data.candidates?.[0]?.content?.parts?.[0]?.text || "Error");
    } catch (e) { setAiResponse("Connection Error"); } 
    finally { setAiLoading(false); }
  };

  // --- HELPERS ---
  const addServiceToSale = (id) => {
    const s = services.find(ser => ser.id === id);
    if (s) setSelectedServices([...selectedServices, { ...s, uniqueId: Math.random(), quantity: 1, staffId: staff[0]?.id }]);
  };
  
  const getCustomerHistory = (cid) => transactions.filter(t => t.customerId === cid);
  
  const getTopServices = () => {
    const counts = {};
    transactions.forEach(t => {
        if(t.items) t.items.forEach(i => counts[i.serviceName] = (counts[i.serviceName] || 0) + i.price);
        else if(t.service !== 'Balance Top-up') counts[t.service] = (counts[t.service] || 0) + t.amount;
    });
    return Object.entries(counts).sort((a,b) => b[1] - a[1]).slice(0, 3);
  };

  // --- RENDER ---
  if (loading) return <div className="h-screen flex items-center justify-center gap-2 text-rose-500"><Loader2 className="animate-spin"/> Loading Cloud Data...</div>;

  return (
    <div className="flex h-screen bg-slate-50 font-sans text-slate-800">
      
      {/* GLOBAL CONFIRMATION MODAL */}
      {confirmModal.isOpen && (
        <div className="fixed inset-0 bg-black/60 z-[60] flex items-center justify-center p-4 backdrop-blur-sm">
            <div className="bg-white rounded-2xl w-full max-w-sm p-6 shadow-2xl animate-in fade-in zoom-in duration-200">
                <div className="flex items-center gap-3 text-rose-600 mb-2">
                    <AlertTriangle/>
                    <h3 className="font-bold text-lg">{confirmModal.title}</h3>
                </div>
                <p className="text-slate-600 mb-6">{confirmModal.message}</p>
                <div className="flex gap-3">
                    <button onClick={() => setConfirmModal({...confirmModal, isOpen: false})} disabled={isProcessing} className="flex-1 p-3 bg-slate-100 rounded-xl font-medium hover:bg-slate-200 disabled:opacity-50">Cancel</button>
                    <button onClick={confirmModal.onConfirm} disabled={isProcessing} className="flex-1 p-3 bg-rose-600 text-white rounded-xl font-bold hover:bg-rose-700 disabled:opacity-50 flex justify-center">
                        {isProcessing ? <Loader2 className="animate-spin"/> : 'Confirm'}
                    </button>
                </div>
            </div>
        </div>
      )}

      {/* 1. QUICK ADD MODAL */}
      {quickAddModal && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4 backdrop-blur-sm">
          <div className="bg-white rounded-2xl w-full max-w-sm shadow-2xl p-6">
            <div className="flex justify-between mb-4"><h3 className="font-bold text-lg">New Customer</h3><button onClick={() => setQuickAddModal(false)}><X/></button></div>
            <input className="w-full p-3 border rounded-xl mb-3 bg-slate-50" placeholder="Name" value={quickCustomerForm.name} onChange={e => setQuickCustomerForm({...quickCustomerForm, name: e.target.value})} autoFocus/>
            <input className="w-full p-3 border rounded-xl mb-3 bg-slate-50" placeholder="Phone" value={quickCustomerForm.phone} onChange={handlePhoneCheck}/>
            {phoneCheckStatus?.status === 'new' && <div className="text-emerald-600 text-xs mb-3 font-bold bg-emerald-50 p-2 rounded">✅ New Number</div>}
            {phoneCheckStatus?.status === 'exists' && <div className="text-rose-600 text-xs mb-3 font-bold bg-rose-50 p-2 rounded">⚠️ Already Exists: {phoneCheckStatus.name}</div>}
            <button onClick={submitQuickAddCustomer} disabled={phoneCheckStatus?.status === 'exists' || isProcessing} className="w-full bg-slate-900 text-white p-3 rounded-xl font-bold disabled:opacity-50 hover:bg-slate-800">
                 {isProcessing ? <Loader2 className="animate-spin mx-auto"/> : 'Create Profile'}
            </button>
          </div>
        </div>
      )}

      {/* 2. TOP UP MODAL */}
      {topUpModal.isOpen && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4 backdrop-blur-sm">
          <div className="bg-white rounded-2xl w-full max-w-sm p-6 shadow-2xl">
            <h3 className="font-bold text-lg mb-1">Top Up Balance</h3>
            <p className="mb-4 text-sm text-slate-500">For {topUpModal.customerName}</p>
            <div className="relative mb-6">
                <span className="absolute left-4 top-3 text-xl font-bold text-slate-400">$</span>
                <input type="number" className="w-full p-3 pl-8 border rounded-xl text-2xl font-bold" placeholder="0.00" value={topUpAmount} onChange={e => setTopUpAmount(e.target.value)} autoFocus/>
            </div>
            <div className="flex gap-3">
                <button onClick={() => setTopUpModal({...topUpModal, isOpen: false})} disabled={isProcessing} className="flex-1 p-3 bg-slate-100 rounded-xl font-medium hover:bg-slate-200">Cancel</button>
                <button onClick={submitTopUp} disabled={isProcessing} className="flex-1 p-3 bg-rose-600 text-white rounded-xl font-bold hover:bg-rose-700 flex justify-center">
                    {isProcessing ? <Loader2 className="animate-spin"/> : 'Confirm'}
                </button>
            </div>
          </div>
        </div>
      )}

      {/* 3. HISTORY MODAL */}
      {historyModal.isOpen && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4 backdrop-blur-sm">
          <div className="bg-white rounded-2xl w-full max-w-lg p-0 shadow-2xl overflow-hidden flex flex-col max-h-[80vh]">
            <div className="p-4 border-b bg-slate-50 flex justify-between items-center">
                <div><h3 className="font-bold text-lg">Visit History</h3><p className="text-xs text-slate-500">{historyModal.customerName}</p></div>
                <button onClick={() => setHistoryModal({...historyModal, isOpen: false})} className="p-2 hover:bg-slate-200 rounded-full"><X size={20}/></button>
            </div>
            <div className="overflow-y-auto p-4 space-y-3">
                {getCustomerHistory(historyModal.customerId).length === 0 ? (
                    <div className="text-center text-slate-400 py-8">No visits recorded yet.</div>
                ) : (
                    getCustomerHistory(historyModal.customerId).map(t => (
                        <div key={t.id} className="border rounded-xl p-3 hover:bg-slate-50 transition-colors">
                            <div className="flex justify-between items-start mb-2">
                                <div className="font-bold text-rose-600">{t.service}</div>
                                <div className="font-bold">${t.amount}</div>
                            </div>
                            <div className="flex justify-between items-end text-xs text-slate-500">
                                <div>{new Date(t.date).toLocaleString()} • {t.type}</div>
                                <button onClick={() => handleDeleteTransaction(t)} className="text-red-400 hover:text-red-600 flex items-center gap-1 hover:bg-red-50 px-2 py-1 rounded transition-colors"><Trash2 size={12}/> Delete</button>
                            </div>
                        </div>
                    ))
                )}
            </div>
          </div>
        </div>
      )}

      {/* SIDEBAR */}
      <aside className="w-64 bg-white border-r border-slate-100 p-6 hidden md:flex flex-col">
        <div className="flex items-center gap-3 mb-10 px-2">
          <div className="bg-gradient-to-br from-rose-500 to-pink-600 p-2 rounded-xl text-white shadow-lg shadow-rose-200"><Scissors size={24}/></div>
          <div><h1 className="text-xl font-bold text-slate-900 leading-none">Glow Nails</h1><div className="text-[10px] text-emerald-500 font-bold mt-1 tracking-wide flex items-center gap-1"><Cloud size={10}/> CLOUD SYNC</div></div>
        </div>
        <nav className="space-y-2 flex-1">
          {[
            {id: 'dashboard', icon: LayoutDashboard, label: 'Dashboard'},
            {id: 'sales', icon: CreditCard, label: 'New Sale'},
            {id: 'customers', icon: Users, label: 'Customers'},
            {id: 'staff', icon: UserCog, label: 'Staff'},
            {id: 'ai-assistant', icon: Bot, label: 'AI Helper'},
            {id: 'services', icon: Sparkles, label: 'Services'},
          ].map(item => (
            <button key={item.id} onClick={() => setView(item.id)} className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl transition-all font-medium ${view === item.id ? 'bg-slate-900 text-white shadow-lg' : 'text-slate-500 hover:bg-slate-50'}`}>
              <item.icon size={18} /><span>{item.label}</span>
            </button>
          ))}
        </nav>
      </aside>

      {/* MAIN CONTENT */}
      <main className="flex-1 overflow-y-auto p-4 md:p-8 max-w-6xl mx-auto w-full">
        {/* Mobile Header */}
        <div className="md:hidden flex justify-between items-center mb-6">
            <h1 className="font-bold text-lg text-slate-900 flex items-center gap-2"><Scissors className="text-rose-500"/> Glow Nails</h1>
            <div className="text-xs bg-emerald-100 text-emerald-700 px-2 py-1 rounded-full flex items-center gap-1"><Cloud size={12}/> Online</div>
        </div>

        {view === 'dashboard' && (
            <div className="space-y-6">
                <header><h2 className="text-2xl font-bold text-slate-900">Dashboard</h2></header>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                    <div className="bg-gradient-to-br from-rose-500 to-pink-600 rounded-2xl p-6 text-white shadow-xl shadow-rose-200">
                        <p className="text-rose-100 font-medium mb-1">Today's Revenue</p>
                        <h3 className="text-4xl font-bold">${transactions.filter(t => new Date(t.date).toDateString() === new Date().toDateString()).reduce((sum, t) => sum + t.amount, 0)}</h3>
                    </div>
                    <div className="bg-white rounded-2xl p-6 border shadow-sm">
                        <p className="text-slate-400 mb-1">Active Customers</p>
                        <h3 className="text-4xl font-bold text-slate-800">{customers.length}</h3>
                    </div>
                    <div className="bg-white rounded-2xl p-6 border shadow-sm">
                        <p className="text-slate-400 mb-1">Transactions (All Time)</p>
                        <h3 className="text-4xl font-bold text-slate-800">{transactions.length}</h3>
                    </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {/* Recent Transactions */}
                    <div className="bg-white rounded-2xl border shadow-sm overflow-hidden flex flex-col">
                        <div className="p-6 border-b flex justify-between items-center">
                            <h3 className="font-bold text-lg flex items-center gap-2"><History size={18} className="text-slate-400"/> Recent Sales</h3>
                            <button onClick={handleExportSales} className="text-xs text-rose-600 font-bold bg-rose-50 px-3 py-1 rounded-full hover:bg-rose-100">Export CSV</button>
                        </div>
                        <div className="divide-y max-h-80 overflow-y-auto">
                            {transactions.slice(0, 10).map(t => (
                                <div key={t.id} className="p-4 flex justify-between items-center hover:bg-slate-50">
                                    <div><p className="font-medium text-sm">{t.service}</p><p className="text-xs text-slate-400">{t.customerName} • {new Date(t.date).toLocaleDateString()}</p></div>
                                    <div className="text-right font-bold text-slate-700">${t.amount}</div>
                                </div>
                            ))}
                            {transactions.length === 0 && <div className="p-8 text-center text-slate-400">No sales yet.</div>}
                        </div>
                    </div>

                    {/* Top Services */}
                    <div className="bg-white rounded-2xl border shadow-sm overflow-hidden h-fit">
                        <div className="p-6 border-b"><h3 className="font-bold text-lg flex items-center gap-2"><TrendingUp size={18} className="text-slate-400"/> Best Sellers</h3></div>
                        <div className="p-4 space-y-3">
                            {getTopServices().map(([name, val], i) => (
                                <div key={name} className="flex items-center gap-4">
                                    <div className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-sm ${i===0 ? 'bg-yellow-100 text-yellow-600' : i===1 ? 'bg-slate-100 text-slate-600' : 'bg-orange-50 text-orange-600'}`}>#{i+1}</div>
                                    <div className="flex-1 font-medium text-slate-700">{name}</div>
                                    <div className="font-bold text-slate-900">${val}</div>
                                </div>
                            ))}
                            {getTopServices().length === 0 && <div className="text-center text-slate-400 py-4">No data available.</div>}
                        </div>
                    </div>
                </div>
            </div>
        )}

        {view === 'sales' && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 h-[calc(100vh-100px)]">
                {/* LEFT: Service Selector */}
                <div className="lg:col-span-2 bg-white rounded-2xl shadow-sm border flex flex-col overflow-hidden">
                    <div className="p-4 border-b bg-slate-50 flex gap-2">
                         <div className="flex-1 relative">
                            <Search className="absolute left-3 top-3 text-slate-400" size={18}/>
                            <input className="w-full pl-10 p-2.5 border rounded-xl" placeholder="Search service..." onChange={e => setSearchTerm(e.target.value)}/>
                         </div>
                    </div>
                    <div className="flex-1 overflow-y-auto p-4 grid grid-cols-2 md:grid-cols-3 gap-3 content-start">
                        {services.filter(s => s.name.toLowerCase().includes(searchTerm.toLowerCase())).map(s => (
                            <button key={s.id} onClick={() => addServiceToSale(s.id)} className="flex flex-col items-start p-4 border rounded-xl hover:border-rose-500 hover:bg-rose-50 transition-all text-left">
                                <span className="font-bold text-slate-800">{s.name}</span>
                                <span className="text-rose-600 font-bold mt-1">${s.price}</span>
                            </button>
                        ))}
                    </div>
                </div>

                {/* RIGHT: Cart / Checkout */}
                <div className="bg-white rounded-2xl shadow-xl shadow-slate-200 border flex flex-col">
                    <div className="p-4 border-b bg-slate-900 text-white rounded-t-2xl">
                        <label className="text-xs text-slate-400 uppercase font-bold">Customer</label>
                        <div className="flex gap-2 mt-1">
                            <select className="flex-1 bg-slate-800 border-none rounded text-white outline-none cursor-pointer" value={saleCustomer} onChange={e => {setSaleCustomer(e.target.value); setUseBalance(false);}}>
                                <option value="">Walk-in / Guest</option>
                                {customers.map(c => <option key={c.id} value={c.id}>{c.name} (Bal: ${c.balance})</option>)}
                            </select>
                            <button onClick={() => setQuickAddModal(true)} className="bg-emerald-500 text-white p-1 rounded hover:bg-emerald-400"><Plus size={16}/></button>
                        </div>
                    </div>
                    
                    <div className="flex-1 overflow-y-auto p-4 space-y-3">
                        {selectedServices.length === 0 && <div className="text-center text-slate-400 mt-10">Cart is empty</div>}
                        {selectedServices.map(s => (
                            <div key={s.uniqueId} className="flex justify-between items-start border-b pb-3">
                                <div>
                                    <div className="font-medium text-sm">{s.name}</div>
                                    <div className="flex gap-2 mt-1">
                                        <select className="text-xs bg-slate-50 border rounded p-1" value={s.staffId || ''} onChange={e => {
                                            setSelectedServices(selectedServices.map(i => i.uniqueId === s.uniqueId ? {...i, staffId: e.target.value} : i))
                                        }}>
                                            <option value="unassigned">No Staff</option>
                                            {staff.map(st => <option key={st.id} value={st.id}>{st.name}</option>)}
                                        </select>
                                        {s.unitEnabled && <input type="number" min="1" className="w-12 text-xs border rounded p-1 text-center" value={s.quantity} onChange={e => {
                                             setSelectedServices(selectedServices.map(i => i.uniqueId === s.uniqueId ? {...i, quantity: Math.max(1, parseInt(e.target.value)||1)} : i))
                                        }}/>}
                                    </div>
                                </div>
                                <div className="flex flex-col items-end gap-1">
                                    <span className="font-bold">${s.price * (s.quantity || 1)}</span>
                                    <button onClick={() => setSelectedServices(selectedServices.filter(i => i.uniqueId !== s.uniqueId))} className="text-slate-300 hover:text-red-500"><X size={14}/></button>
                                </div>
                            </div>
                        ))}
                    </div>

                    <div className="p-4 bg-slate-50 border-t">
                        {saleCustomer && customers.find(c=>c.id===saleCustomer)?.balance > 0 && (
                            <label className="flex items-center gap-2 mb-3 cursor-pointer select-none">
                                <input type="checkbox" checked={useBalance} onChange={e => setUseBalance(e.target.checked)} className="w-4 h-4 text-rose-600 rounded"/>
                                <span className="text-sm">Use Balance (${customers.find(c=>c.id===saleCustomer).balance})</span>
                            </label>
                        )}
                        <div className="flex justify-between items-center mb-4">
                            <span className="text-slate-500">Total Due</span>
                            <span className="text-3xl font-bold text-slate-900">${saleAmount || '0.00'}</span>
                        </div>
                        <button onClick={handleAddTransaction} disabled={isProcessing} className="w-full bg-rose-600 text-white py-4 rounded-xl font-bold text-lg hover:bg-rose-700 shadow-lg shadow-rose-200 active:scale-95 transition-all disabled:opacity-70 flex justify-center">
                            {isProcessing ? <Loader2 className="animate-spin"/> : 'Charge'}
                        </button>
                    </div>
                </div>
            </div>
        )}

        {view === 'customers' && (
            <div className="space-y-6">
                <div className="flex flex-col md:flex-row justify-between items-center gap-4">
                    <h2 className="text-2xl font-bold">Customers</h2>
                    <div className="flex gap-2 w-full md:w-auto">
                        <input className="p-2 border rounded-xl w-full md:w-64" placeholder="Search name or phone..." value={searchTerm} onChange={e => setSearchTerm(e.target.value)}/>
                        <input type="file" ref={fileInputRef} className="hidden" accept=".csv" onChange={handleFileUpload}/>
                        <button onClick={() => fileInputRef.current.click()} className="bg-white border text-slate-600 px-3 rounded-xl hover:bg-slate-50"><Upload size={18}/></button>
                        <button onClick={() => setQuickAddModal(true)} className="bg-slate-900 text-white px-4 py-2 rounded-xl font-bold flex items-center gap-2"><Plus size={18}/> New</button>
                    </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {customers.filter(c => c.name.toLowerCase().includes(searchTerm.toLowerCase()) || c.phone.includes(searchTerm)).map(c => (
                        <div key={c.id} className="bg-white p-5 rounded-2xl border hover:shadow-md transition-shadow">
                            <div className="flex justify-between items-start mb-3">
                                <div className="flex items-center gap-3">
                                    <div className="w-10 h-10 bg-slate-100 rounded-full flex items-center justify-center text-slate-500 font-bold text-lg">{c.name.charAt(0)}</div>
                                    <div><h3 className="font-bold text-slate-900">{c.name}</h3><p className="text-xs text-slate-400">{c.phone}</p></div>
                                </div>
                                <span className={`text-[10px] px-2 py-1 rounded-full font-bold ${c.balance > 0 ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}>${c.balance}</span>
                            </div>
                            <div className="grid grid-cols-2 gap-2 mt-4">
                                <button onClick={() => openTopUpModal(c)} className="py-2 px-3 rounded-lg bg-emerald-50 text-emerald-700 text-xs font-bold flex items-center justify-center gap-1 hover:bg-emerald-100"><Wallet size={14}/> Top Up</button>
                                <button onClick={() => { setHistoryModal({isOpen: true, customerId: c.id, customerName: c.name}); }} className="py-2 px-3 rounded-lg bg-indigo-50 text-indigo-700 text-xs font-bold flex items-center justify-center gap-1 hover:bg-indigo-100"><History size={14}/> History</button>
                                <button onClick={() => { setAiContextCustomer(c); setAiPrompt(`Write a friendly WhatsApp message to ${c.name}. We haven't seen them in a while. Offer a promo.`); setView('ai-assistant'); }} className="py-2 px-3 rounded-lg bg-purple-50 text-purple-700 text-xs font-bold flex items-center justify-center gap-1 hover:bg-purple-100"><Sparkles size={14}/> AI Draft</button>
                                <button onClick={() => requestDelete('customers', c.id, c.name)} className="py-2 px-3 rounded-lg bg-slate-50 text-slate-400 text-xs font-bold flex items-center justify-center gap-1 hover:bg-red-50 hover:text-red-500"><Trash2 size={14}/> Delete</button>
                            </div>
                        </div>
                    ))}
                </div>
            </div>
        )}

        {view === 'staff' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                <div>
                    <h2 className="text-2xl font-bold mb-4">Staff Members</h2>
                    <div className="bg-white p-4 rounded-xl border mb-4 flex gap-2">
                         <input className="flex-1 p-2 border rounded-lg bg-slate-50" placeholder="Staff Name" value={newStaff.name} onChange={e => setNewStaff({...newStaff, name: e.target.value})}/>
                         <input className="w-20 p-2 border rounded-lg bg-slate-50" type="number" placeholder="Comm %" value={newStaff.rate} onChange={e => setNewStaff({...newStaff, rate: e.target.value})}/>
                         <button onClick={() => { if(newStaff.name) { addDocToCollection('staff', {name: newStaff.name, rate: Number(newStaff.rate)}); setNewStaff({name:'', rate:''}) } }} className="bg-slate-900 text-white px-4 rounded-lg font-bold">Add</button>
                    </div>
                    <div className="space-y-3">
                        {staff.map(s => (
                            <div key={s.id} className="bg-white p-4 rounded-xl border flex justify-between items-center shadow-sm">
                                <div><div className="font-bold">{s.name}</div><div className="text-xs text-slate-500">Commission Rate: {s.rate}%</div></div>
                                <button onClick={() => requestDelete('staff', s.id, s.name)} className="text-slate-300 hover:text-red-500"><Trash2 size={16}/></button>
                            </div>
                        ))}
                    </div>
                </div>
                <div>
                    <h2 className="text-2xl font-bold mb-4">Performance (All Time)</h2>
                    <div className="bg-white rounded-xl border overflow-hidden">
                        {staff.map(s => {
                            let sales = 0, comm = 0;
                            transactions.forEach(t => { if(t.items) t.items.forEach(i => { if(i.staffId === s.id) { sales += i.price; comm += i.commission; }}) });
                            return (
                                <div key={s.id} className="p-4 border-b last:border-0 flex justify-between items-center">
                                    <div className="font-medium">{s.name}</div>
                                    <div className="text-right"><div className="text-xs text-slate-400">Sales: ${sales}</div><div className="font-bold text-emerald-600">Comm: ${comm.toFixed(2)}</div></div>
                                </div>
                            )
                        })}
                    </div>
                </div>
            </div>
        )}

        {view === 'ai-assistant' && (
            <div className="max-w-2xl mx-auto mt-10">
                <div className="bg-gradient-to-r from-purple-600 to-indigo-600 text-white p-8 rounded-2xl shadow-xl mb-6">
                    <h2 className="text-3xl font-bold mb-2 flex items-center gap-3"><Bot size={32}/> AI Assistant</h2>
                    <p className="text-purple-100 opacity-90">Generate marketing messages, translations, or reply ideas instantly.</p>
                </div>
                <div className="bg-white p-6 rounded-2xl border shadow-sm">
                    <textarea className="w-full p-4 border rounded-xl h-32 mb-4 focus:ring-2 focus:ring-purple-500 outline-none resize-none bg-slate-50" placeholder="e.g. Write a promotion for 20% off Gel Nails for Chinese New Year..." value={aiPrompt} onChange={e => setAiPrompt(e.target.value)}></textarea>
                    <div className="flex justify-between items-center">
                        <span className="text-xs text-slate-400">{aiContextCustomer && `Drafting for: ${aiContextCustomer.name}`}</span>
                        <button onClick={handleCallGemini} disabled={aiLoading} className="bg-purple-600 text-white px-8 py-3 rounded-xl font-bold hover:bg-purple-700 flex items-center gap-2">{aiLoading ? <Loader2 className="animate-spin"/> : <Sparkles size={18}/>} Generate</button>
                    </div>
                </div>
                {aiResponse && (
                    <div className="mt-6 bg-white p-6 rounded-2xl border border-purple-100 shadow-sm relative group">
                        <div className="whitespace-pre-wrap text-slate-700 leading-relaxed">{aiResponse}</div>
                        <button onClick={() => navigator.clipboard.writeText(aiResponse)} className="absolute top-4 right-4 text-slate-300 hover:text-purple-600 opacity-0 group-hover:opacity-100 transition-opacity"><Copy/></button>
                    </div>
                )}
            </div>
        )}

        {view === 'services' && (
            <div className="max-w-3xl mx-auto">
                 <h2 className="text-2xl font-bold mb-6">Service Menu</h2>
                 <div className="bg-white p-4 rounded-xl border mb-6 flex gap-2 shadow-sm">
                    <input className="flex-1 p-3 border rounded-xl bg-slate-50" placeholder="Service Name (e.g. Gel Manicure)" value={newServiceItem.name} onChange={e => setNewServiceItem({...newServiceItem, name: e.target.value})}/>
                    <input className="w-24 p-3 border rounded-xl bg-slate-50" type="number" placeholder="$$" value={newServiceItem.price} onChange={e => setNewServiceItem({...newServiceItem, price: e.target.value})}/>
                    <div className="flex items-center px-3 border rounded-xl bg-slate-50"><label className="flex items-center gap-2 text-sm cursor-pointer"><input type="checkbox" checked={newServiceItem.unitEnabled} onChange={e => setNewServiceItem({...newServiceItem, unitEnabled: e.target.checked})}/> Units?</label></div>
                    <button onClick={() => { if(newServiceItem.name && newServiceItem.price) { addDocToCollection('services', {name: newServiceItem.name, price: Number(newServiceItem.price), unitEnabled: newServiceItem.unitEnabled}); setNewServiceItem({name:'', price:'', unitEnabled: false}); }}} className="bg-slate-900 text-white px-6 rounded-xl font-bold">Add</button>
                </div>
                <div className="bg-white rounded-xl border divide-y shadow-sm">
                    {services.map(s => (
                        <div key={s.id} className="p-4 flex justify-between items-center hover:bg-slate-50">
                            <div><div className="font-bold text-slate-800">{s.name}</div><div className="text-xs text-slate-500 font-medium">${s.price} {s.unitEnabled && '/ unit'}</div></div>
                            <button onClick={() => requestDelete('services', s.id, s.name)} className="text-slate-300 hover:text-red-500 p-2"><Trash2 size={18}/></button>
                        </div>
                    ))}
                    {services.length === 0 && <div className="p-8 text-center text-slate-400">No services added yet.</div>}
                </div>
            </div>
        )}
      </main>

      {/* MOBILE NAV BOTTOM */}
      <div className="md:hidden fixed bottom-0 w-full bg-white border-t flex justify-around p-3 pb-safe z-40">
        {[
            {id: 'dashboard', icon: LayoutDashboard}, {id: 'sales', icon: CreditCard}, 
            {id: 'customers', icon: Users}, {id: 'staff', icon: UserCog}
        ].map(item => (
             <button key={item.id} onClick={() => setView(item.id)} className={`${view === item.id ? 'text-rose-600' : 'text-slate-300'}`}><item.icon size={24}/></button>
        ))}
        <button onClick={() => setView('ai-assistant')} className={`${view === 'ai-assistant' ? 'text-purple-600' : 'text-slate-300'}`}><Bot size={24}/></button>
      </div>
    </div>
  );
}
