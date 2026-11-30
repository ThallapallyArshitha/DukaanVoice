import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Mic, MicOff, Store, IndianRupee, ReceiptText, Trash2, Check, Edit3, Volume2, Languages, Sparkles } from 'lucide-react';
import './styles.css';

const STORAGE_KEY = 'dukaanvoice-sales-v1';

const starterTransactions = [
  { id: 'demo-1', item: 'Milk packets', quantity: 2, amount: 60, createdAt: new Date(Date.now() - 1000 * 60 * 40).toISOString() },
  { id: 'demo-2', item: 'Rice bag', quantity: 1, amount: 1200, createdAt: new Date(Date.now() - 1000 * 60 * 90).toISOString() },
  { id: 'demo-3', item: 'Bread', quantity: 3, amount: 90, createdAt: new Date(Date.now() - 1000 * 60 * 150).toISOString() }
];


function readSavedTransactions() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw === null) return starterTransactions;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : starterTransactions;
  } catch {
    return starterTransactions;
  }
}


function formatMoney(value) {
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(Number(value || 0));
}


function formatTime(isoDate) {
  return new Date(isoDate).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
}


function parseSaleText(text) {
  const normalized = text.trim().replace(/,/g, '').toLowerCase();
  const priceMatch = normalized.match(/(?:₹|rs\.?|rupees?\s*)\s*(\d+(?:\.\d+)?)/) || normalized.match(/(\d+(?:\.\d+)?)\s*(?:rupees?|rs\.?|₹)/);
  const amount = priceMatch ? Number(priceMatch[1]) : null;
  const qtyMatch = normalized.match(/(?:sold|sell|sale of|added|add|\b)(?:\s+me)?\s*(\d+(?:\.\d+)?)\s*/);
  let quantity = qtyMatch ? Number(qtyMatch[1]) : null;
  if (quantity === null) {
    const numbers = normalized.match(/\d+(?:\.\d+)?/g) || [];
    if (numbers.length >= 2) quantity = Number(numbers[0]);
    else quantity = 1;
  }
  const amountNumbers = normalized.match(/\d+(?:\.\d+)?/g) || [];
  if (!priceMatch && amountNumbers.length >= 2) {
    const last = Number(amountNumbers[amountNumbers.length - 1]);
    if (last !== quantity) return { quantity, amount: last, item: extractItemName(normalized, amountNumbers) };
  }
  return { quantity, amount, item: extractItemName(normalized, amountNumbers) };
}


function extractItemName(text, numbers) {
  let cleaned = text;
  cleaned = cleaned.replace(/(?:₹|rs\.?|rupees?\s*)\s*\d+(?:\.\d+)?/gi, ' ');
  cleaned = cleaned.replace(/\d+(?:\.\d+)?\s*(?:rupees?|rs\.?|₹)/gi, ' ');
  cleaned = cleaned.replace(/\b(?:i|just|have|had|today|sold|sell|sale|of|for|at|rupees?|rs)\b/gi, ' ');
  cleaned = cleaned.replace(/\b\d+(?:\.\d+)?\b/g, ' ');
  cleaned = cleaned.replace(/[.,!?]/g, ' ').replace(/\s+/g, ' ').trim();
  return cleaned ? cleaned.replace(/\b\w/g, (char) => char.toUpperCase()) : 'Item';
}


function speak(text) {
  if (!('speechSynthesis' in window)) return;
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = 'en-IN';
  utterance.rate = 0.95;
  window.speechSynthesis.speak(utterance);
}


function useSpeechRecognition(onText, onError, language) {
  const recognitionRef = useRef(null);
  const supported = typeof window !== 'undefined' && ('SpeechRecognition' in window || 'webkitSpeechRecognition' in window);
  useEffect(() => {
    if (!supported) return;
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    const recognition = new SpeechRecognition();
    recognition.lang = language;
    recognition.interimResults = false;
    recognition.continuous = false;
    recognition.onresult = (event) => onText(event.results[0][0].transcript);
    recognition.onerror = (event) => onError(event.error || 'Speech recognition failed');
    recognitionRef.current = recognition;
    return () => {
      try { recognition.stop(); } catch { /* no active session */ }
    };
  }, [supported, onText, onError, language]);
  return { supported, start: () => recognitionRef.current?.start(), stop: () => recognitionRef.current?.stop() };
}


function App() {
  const [transactions, setTransactions] = useState(readSavedTransactions);
  const [draftText, setDraftText] = useState('');
  const [parsedSale, setParsedSale] = useState(null);
  const [listening, setListening] = useState(false);
  const [status, setStatus] = useState('Tap the microphone and say what you sold.');
  const [language, setLanguage] = useState('en-IN');
  const [showManual, setShowManual] = useState(false);
  const [manualItem, setManualItem] = useState('');
  const [manualQuantity, setManualQuantity] = useState('1');
  const [manualAmount, setManualAmount] = useState('');
  const [editing, setEditing] = useState(false);
  const [editedItem, setEditedItem] = useState('');
  const [editedQuantity, setEditedQuantity] = useState('1');
  const [editedAmount, setEditedAmount] = useState('');
  const recognitionRef = useRef(null);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(transactions));
  }, [transactions]);

  const onSpeechText = (text) => {
    setDraftText(text);
    const result = parseSaleText(text);
    setParsedSale(result);
    setListening(false);
    setStatus('Please review your sale before saving.');
  };
  const onSpeechError = (error) => {
    setListening(false);
    setStatus(`Voice input issue: ${error}. Try again or enter the sale manually.`);
  };
  const speech = useSpeechRecognition(onSpeechText, onSpeechError, language);
  recognitionRef.current = speech;

  const totalToday = useMemo(() => transactions.filter((sale) => new Date(sale.createdAt).toDateString() === new Date().toDateString()).reduce((sum, sale) => sum + Number(sale.amount), 0), [transactions]);
  const countToday = useMemo(() => transactions.filter((sale) => new Date(sale.createdAt).toDateString() === new Date().toDateString()).length, [transactions]);

  function startListening() {
    if (!speech.supported) {
      setStatus('Speech recognition is not available in this browser. Use the manual sale form below.');
      setShowManual(true);
      return;
    }
    setDraftText('');
    setParsedSale(null);
    setListening(true);
    setStatus('Listening… speak your sale now.');
    try { speech.start(); } catch (error) { setListening(false); setStatus('Microphone could not start. Please try again.'); }
  }

  function stopListening() {
    speech.stop();
    setListening(false);
    setStatus('Stopped listening. You can try again.');
  }

  function createDraft(item, quantity, amount) {
    const cleanItem = item.trim();
    const q = Number(quantity);
    const price = Number(amount);
    if (!cleanItem || !Number.isFinite(q) || q <= 0 || !Number.isFinite(price) || price <= 0) {
      setStatus('Please enter a product, quantity, and amount greater than zero.');
      return;
    }
    setParsedSale({ item: cleanItem, quantity: q, amount: price });
    setDraftText(`${q} ${cleanItem} for ${price} rupees`);
    setShowManual(false);
    setEditing(false);
    setStatus('Please review your sale before saving.');
  }

  function openEdit() {
    setEditedItem(parsedSale.item);
    setEditedQuantity(String(parsedSale.quantity));
    setEditedAmount(parsedSale.amount === null ? '' : String(parsedSale.amount));
    setEditing(true);
  }

  function saveSale() {
    if (!parsedSale || parsedSale.amount === null || parsedSale.amount <= 0 || parsedSale.quantity <= 0 || !parsedSale.item.trim()) {
      setStatus('Sale details are incomplete. Please edit and enter a valid amount.');
      setEditing(true);
      return;
    }
    const sale = { ...parsedSale, id: crypto.randomUUID(), createdAt: new Date().toISOString() };
    setTransactions((current) => [sale, ...current]);
    const confirmation = `Sale saved. ${sale.quantity} ${sale.item}, ${formatMoney(sale.amount)}.`;
    setParsedSale(null);
    setDraftText('');
    setStatus(confirmation);
    speak(confirmation);
  }

  function cancelDraft() {
    setParsedSale(null);
    setDraftText('');
    setEditing(false);
    setStatus('Sale cancelled. Nothing was saved.');
  }

  function removeSale(id) {
    setTransactions((current) => current.filter((sale) => sale.id !== id));
    setStatus('Transaction removed.');
  }

  function resetDemo() {
    setTransactions([]);
    setParsedSale(null);
    setDraftText('');
    setStatus('Demo data cleared. Start recording a sale.');
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand-mark"><Store size={22} /></div>
        <div className="brand-text"><strong>DukaanVoice</strong><span>Your shop, just by speaking</span></div>
        <div className="language-select"><Languages size={16} /><select value={language} onChange={(event) => { setLanguage(event.target.value); if (recognitionRef.current) { setStatus('Language changed. Start a new voice recording.'); } }} aria-label="Speech language"><option value="en-IN">English</option><option value="hi-IN">Hindi</option><option value="te-IN">Telugu</option></select></div>
      </header>

      <main>
        <section className="welcome"><p className="eyebrow">YOUR VOICE-POWERED SHOP ASSISTANT</p><h1>Namaste, shop owner! <span>👋</span></h1><p>Record your sales in seconds. No typing, no complicated menus.</p></section>

        <section className="sales-overview">
          <div className="overview-card total-card"><div className="metric-label"><IndianRupee size={16}/>Today's sales</div><div className="metric-value">{formatMoney(totalToday)}</div><div className="metric-foot">Updated when a sale is saved</div></div>
          <div className="overview-card count-card"><div className="metric-label"><ReceiptText size={16}/>Sales recorded</div><div className="metric-value">{countToday}</div><div className="metric-foot">Transactions today</div></div>
        </section>


        <section className="voice-panel">
          <div className={`mic-orbit ${listening ? 'active' : ''}`}>
            <button className={`mic-button ${listening ? 'listening' : ''}`} onClick={listening ? stopListening : startListening} aria-label={listening ? 'Stop listening' : 'Start voice sale'}>
              {listening ? <MicOff size={30}/> : <Mic size={30}/>}
            </button>
          </div>
          <h2>{listening ? 'Listening to you…' : 'Record a sale by voice'}</h2>
          <p className="voice-example">Try: “I sold 3 milk packets for 90 rupees”</p>
          <div className={`status-message ${listening ? 'status-live' : ''}`}><span className="status-dot"/>{status}</div>
          {draftText && <div className="heard-text"><span>Heard you say</span><p>“{draftText}”</p></div>}
          <button className="manual-link" onClick={() => setShowManual((show) => !show)}>{showManual ? 'Hide manual entry' : 'Enter sale manually instead'}</button>
        </section>


        {showManual && <section className="manual-card"><h3>Enter sale details</h3><p>Use this if the microphone is unavailable.</p><form onSubmit={(event) => { event.preventDefault(); createDraft(manualItem, manualQuantity, manualAmount); }}><label>Product name<input value={manualItem} onChange={(event) => setManualItem(event.target.value)} placeholder="e.g. Milk packets" required/></label><div className="form-row"><label>Quantity<input type="number" min="0.01" step="any" value={manualQuantity} onChange={(event) => setManualQuantity(event.target.value)} required/></label><label>Total amount (₹)<input type="number" min="0.01" step="any" value={manualAmount} onChange={(event) => setManualAmount(event.target.value)} placeholder="90" required/></label></div><button className="primary-button" type="submit">Review sale</button></form></section>}


        {parsedSale && <section className="confirm-card"><div className="confirm-head"><div className="confirm-icon"><ReceiptText size={20}/></div><div><h3>Review your sale</h3><p>Check the details before saving</p></div></div>{editing ? <div className="edit-fields"><label>Product<input value={editedItem} onChange={(event) => setEditedItem(event.target.value)}/></label><div className="form-row"><label>Quantity<input type="number" min="0.01" step="any" value={editedQuantity} onChange={(event) => setEditedQuantity(event.target.value)}/>></label><label>Amount (₹)<input type="number" min="0.01" step="any" value={editedAmount} onChange={(event) => setEditedAmount(event.target.value)}/>></label></div><div className="action-row"><button className="secondary-button" onClick={() => setEditing(false)}>Back</button><button className="primary-button" onClick={() => createDraft(editedItem, editedQuantity, editedAmount)}>Update details</button></div></div> : <><div className="sale-details"><div><span>Product</span><strong>{parsedSale.item}</strong></div><div><span>Quantity</span><strong>{parsedSale.quantity}</strong></div><div><span>Total amount</span><strong className="sale-amount">{parsedSale.amount === null ? 'Amount unclear' : formatMoney(parsedSale.amount)}</strong></div></div><div className="action-row"><button className="secondary-button" onClick={cancelDraft}>Cancel</button><button className="edit-button" onClick={openEdit}><Edit3 size={16}/> Edit</button><button className="primary-button" onClick={saveSale}><Check size={17}/> Confirm & save</button></div></>}</section>}


        <section className="transactions-section"><div className="section-heading"><div><h2>Recent transactions</h2><p>Your saved sales for today</p></div><button className="clear-button" onClick={resetDemo} title="Clear demo records"><Trash2 size={15}/> Clear</button></div>{transactions.length === 0 ? <div className="empty-state"><ReceiptText size={28}/><p>No transactions yet.</p><span>Record your first sale using the microphone.</span></div> : <div className="transaction-list">{transactions.slice(0, 8).map((sale) => <article className="transaction-row" key={sale.id}><div className="transaction-avatar"><ReceiptText size={18}/></div><div className="transaction-info"><strong>{sale.item}</strong><span>{sale.quantity} unit{sale.quantity === 1 ? '' : 's'} · {formatTime(sale.createdAt)}</span></div><div className="transaction-price">{formatMoney(sale.amount)}</div><button className="delete-transaction" onClick={() => removeSale(sale.id)} title="Remove sale" aria-label={`Remove ${sale.item}`}><Trash2 size={15}/></button></article>)}</div>}</section>
      </main>
      <footer><span><Sparkles size={14}/> DukaanVoice Prototype</span><span>Voice-first · Made for local shops</span></footer>
    </div>
  );
}


createRoot(document.getElementById('root')).render(<App />);
