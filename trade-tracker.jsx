import { useState, useMemo } from "react";
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, ReferenceLine } from "recharts";

const INITIAL_TRADES = [];

const PAIRS = ["EUR/USD","GBP/USD","USD/JPY","NAS100","SPX500","BTC/USD","XAU/USD","AUD/USD","USD/CAD","EUR/GBP"];

function formatCurrency(v) {
  return (v >= 0 ? "+" : "") + "$" + Math.abs(v).toFixed(2);
}
function formatDate(d) {
  const [y, m, day] = d.split("-");
  return `${day}.${m}.${y}`;
}
function getWeekNumber(dateStr) {
  const d = new Date(dateStr);
  const day = d.getDay();
  const diff = d.getDate() - day + (day === 0 ? -6 : 1);
  const monday = new Date(d.setDate(diff));
  return monday.toISOString().split("T")[0];
}
function getDaysInMonth(year, month) {
  return new Date(year, month + 1, 0).getDate();
}
function getFirstDayOfMonth(year, month) {
  return new Date(year, month, 1).getDay();
}

const MONTH_NAMES = ["January","February","March","April","May","June","July","August","September","October","November","December"];

export default function App() {
  const [trades, setTrades] = useState(INITIAL_TRADES);
  const [view, setView] = useState("dashboard"); // dashboard | log | add | edit
  const [editingTrade, setEditingTrade] = useState(null);
  const [calMonth, setCalMonth] = useState({ year: 2026, month: 4 }); // May 2026 = month index 4
  const [form, setForm] = useState({ date: "", time: "", pair: "EUR/USD", direction: "LONG", entry: "", exit: "", size: "1", pnl: "", notes: "" });
  const [filterDir, setFilterDir] = useState("ALL");

  // Stats
  const stats = useMemo(() => {
    const closed = trades.filter(t => t.pnl !== "" && t.pnl !== null && t.pnl !== undefined);
    const totalPnl = closed.reduce((s, t) => s + Number(t.pnl), 0);
    const wins = closed.filter(t => Number(t.pnl) > 0);
    const losses = closed.filter(t => Number(t.pnl) < 0);
    const winRate = closed.length ? (wins.length / closed.length * 100).toFixed(1) : 0;
    const grossWin = wins.reduce((s, t) => s + Number(t.pnl), 0);
    const grossLoss = Math.abs(losses.reduce((s, t) => s + Number(t.pnl), 0));
    const profitFactor = grossLoss > 0 ? (grossWin / grossLoss).toFixed(2) : grossWin > 0 ? "∞" : "0";
    return { totalPnl, winRate, profitFactor, wins: wins.length, losses: losses.length, total: closed.length };
  }, [trades]);

  // Equity curve
  const equityCurve = useMemo(() => {
    const sorted = [...trades].filter(t => t.pnl !== "").sort((a, b) => new Date(a.date + "T" + a.time) - new Date(b.date + "T" + b.time));
    let cumulative = 0;
    return sorted.map(t => {
      cumulative += Number(t.pnl);
      return { date: t.date, pnl: cumulative, label: `${t.date}` };
    });
  }, [trades]);

  // Calendar data
  const calData = useMemo(() => {
    const dayMap = {};
    const weekMap = {};
    trades.forEach(t => {
      if (!t.pnl && t.pnl !== 0) return;
      const pnl = Number(t.pnl);
      dayMap[t.date] = (dayMap[t.date] || 0) + pnl;
      const wk = getWeekNumber(t.date);
      weekMap[wk] = (weekMap[wk] || 0) + pnl;
    });
    return { dayMap, weekMap };
  }, [trades]);

  function openAdd() {
    const today = new Date().toISOString().split("T")[0];
    const now = new Date().toTimeString().slice(0, 5);
    setForm({ date: today, time: now, pair: "EUR/USD", direction: "LONG", entry: "", exit: "", size: "1", pnl: "", notes: "" });
    setEditingTrade(null);
    setView("add");
  }
  function openEdit(trade) {
    setForm({ ...trade, entry: String(trade.entry), exit: String(trade.exit), size: String(trade.size), pnl: String(trade.pnl) });
    setEditingTrade(trade.id);
    setView("edit");
  }
  function saveTrade() {
    const pnl = form.pnl !== "" ? Number(form.pnl) : null;
    if (editingTrade !== null) {
      setTrades(trades.map(t => t.id === editingTrade ? { ...form, id: t.id, pnl, entry: Number(form.entry), exit: Number(form.exit), size: Number(form.size) } : t));
    } else {
      const newId = trades.length ? Math.max(...trades.map(t => t.id)) + 1 : 1;
      setTrades([...trades, { ...form, id: newId, pnl, entry: Number(form.entry), exit: Number(form.exit), size: Number(form.size) }]);
    }
    setView("log");
  }
  function deleteTrade(id) {
    setTrades(trades.filter(t => t.id !== id));
  }

  const filteredTrades = useMemo(() => {
    let t = [...trades].sort((a, b) => new Date(b.date + "T" + b.time) - new Date(a.date + "T" + a.time));
    if (filterDir !== "ALL") t = t.filter(x => x.direction === filterDir);
    return t;
  }, [trades, filterDir]);

  // Calendar rendering
  function renderCalendar() {
    const { year, month } = calMonth;
    const days = getDaysInMonth(year, month);
    const firstDay = getFirstDayOfMonth(year, month);
    const startOffset = firstDay === 0 ? 6 : firstDay - 1; // Monday-start
    const cells = [];
    // blank cells
    for (let i = 0; i < startOffset; i++) cells.push(null);
    for (let d = 1; d <= days; d++) {
      const dateStr = `${year}-${String(month + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
      cells.push(dateStr);
    }
    // Group into weeks
    const weeks = [];
    let i = 0;
    while (i < cells.length) {
      weeks.push(cells.slice(i, i + 7));
      i += 7;
    }
    return (
      <div style={{ overflowX: "auto" }}>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr) 80px", gap: 2, minWidth: 340 }}>
          {["Mon","Tue","Wed","Thu","Fri","Sat","Sun"].map(d => (
            <div key={d} style={{ textAlign: "center", color: "#4ade80", fontSize: 11, fontWeight: 700, paddingBottom: 4, letterSpacing: 1 }}>{d}</div>
          ))}
          <div style={{ textAlign: "center", color: "#4ade80", fontSize: 11, fontWeight: 700, paddingBottom: 4, letterSpacing: 1 }}>WEEK</div>
          {weeks.map((week, wi) => {
            const weekDates = week.filter(Boolean);
            const weekKey = weekDates.length ? getWeekNumber(weekDates[0]) : null;
            const weekPnl = weekKey ? (calData.weekMap[weekKey] || 0) : null;
            return [
              ...week.map((dateStr, di) => {
                if (!dateStr) return <div key={`blank-${wi}-${di}`} style={{ aspectRatio: "1", minHeight: 48 }} />;
                const dayPnl = calData.dayMap[dateStr];
                const today = new Date().toISOString().split("T")[0];
                const isToday = dateStr === today;
                const hasPnl = dayPnl !== undefined;
                const positive = hasPnl && dayPnl >= 0;
                return (
                  <div key={dateStr} style={{
                    background: hasPnl ? (positive ? "rgba(74,222,128,0.18)" : "rgba(239,68,68,0.18)") : "rgba(255,255,255,0.03)",
                    border: isToday ? "1.5px solid #4ade80" : "1px solid rgba(255,255,255,0.06)",
                    borderRadius: 8,
                    padding: "6px 4px",
                    minHeight: 52,
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    justifyContent: "space-between",
                    cursor: hasPnl ? "pointer" : "default",
                    transition: "all 0.15s",
                  }}>
                    <span style={{ fontSize: 11, color: isToday ? "#4ade80" : "#888", fontWeight: isToday ? 700 : 400 }}>{parseInt(dateStr.split("-")[2])}</span>
                    {hasPnl && (
                      <span style={{ fontSize: 10, fontWeight: 700, color: positive ? "#4ade80" : "#ef4444", marginTop: 2 }}>
                        {formatCurrency(dayPnl)}
                      </span>
                    )}
                  </div>
                );
              }),
              <div key={`week-${wi}`} style={{
                background: weekPnl !== null && weekPnl !== 0 ? (weekPnl > 0 ? "rgba(74,222,128,0.1)" : "rgba(239,68,68,0.1)") : "rgba(255,255,255,0.02)",
                border: "1px solid rgba(255,255,255,0.06)",
                borderRadius: 8,
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                minHeight: 52,
                padding: "4px 2px",
              }}>
                {weekPnl !== null && weekPnl !== 0 && (
                  <>
                    <span style={{ fontSize: 9, color: "#666", letterSpacing: 0.5 }}>WK</span>
                    <span style={{ fontSize: 10, fontWeight: 800, color: weekPnl > 0 ? "#4ade80" : "#ef4444" }}>{formatCurrency(weekPnl)}</span>
                  </>
                )}
              </div>
            ];
          })}
        </div>
      </div>
    );
  }

  const CustomTooltip = ({ active, payload }) => {
    if (active && payload && payload.length) {
      const v = payload[0].value;
      return (
        <div style={{ background: "#111", border: "1px solid #4ade80", borderRadius: 8, padding: "8px 14px" }}>
          <div style={{ color: "#888", fontSize: 11 }}>{payload[0].payload.label}</div>
          <div style={{ color: v >= 0 ? "#4ade80" : "#ef4444", fontSize: 15, fontWeight: 700 }}>{formatCurrency(v)}</div>
        </div>
      );
    }
    return null;
  };

  // Form UI
  function renderForm() {
    return (
      <div style={{ padding: "0 0 80px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 24 }}>
          <button onClick={() => setView("log")} style={{ background: "none", border: "none", color: "#4ade80", fontSize: 22, cursor: "pointer", padding: 0 }}>←</button>
          <h2 style={{ color: "#fff", fontSize: 18, fontWeight: 800, margin: 0 }}>{editingTrade ? "Edit Trade" : "Add Trade"}</h2>
        </div>
        {[
          { label: "Date", key: "date", type: "date" },
          { label: "Time", key: "time", type: "time" },
        ].map(f => (
          <div key={f.key} style={{ marginBottom: 14 }}>
            <label style={{ color: "#888", fontSize: 11, letterSpacing: 1, display: "block", marginBottom: 4 }}>{f.label.toUpperCase()}</label>
            <input type={f.type} value={form[f.key]} onChange={e => setForm({ ...form, [f.key]: e.target.value })}
              style={{ width: "100%", background: "#1a1a1a", border: "1px solid #333", borderRadius: 10, color: "#fff", padding: "11px 14px", fontSize: 15, boxSizing: "border-box" }} />
          </div>
        ))}
        <div style={{ marginBottom: 14 }}>
          <label style={{ color: "#888", fontSize: 11, letterSpacing: 1, display: "block", marginBottom: 4 }}>PAIR</label>
          <select value={form.pair} onChange={e => setForm({ ...form, pair: e.target.value })}
            style={{ width: "100%", background: "#1a1a1a", border: "1px solid #333", borderRadius: 10, color: "#fff", padding: "11px 14px", fontSize: 15, boxSizing: "border-box" }}>
            {PAIRS.map(p => <option key={p}>{p}</option>)}
          </select>
        </div>
        <div style={{ marginBottom: 14 }}>
          <label style={{ color: "#888", fontSize: 11, letterSpacing: 1, display: "block", marginBottom: 4 }}>DIRECTION</label>
          <div style={{ display: "flex", gap: 10 }}>
            {["LONG","SHORT"].map(d => (
              <button key={d} onClick={() => setForm({ ...form, direction: d })}
                style={{ flex: 1, padding: "11px 0", borderRadius: 10, border: "1.5px solid " + (form.direction === d ? (d === "LONG" ? "#4ade80" : "#ef4444") : "#333"),
                  background: form.direction === d ? (d === "LONG" ? "rgba(74,222,128,0.12)" : "rgba(239,68,68,0.12)") : "#1a1a1a",
                  color: form.direction === d ? (d === "LONG" ? "#4ade80" : "#ef4444") : "#888", fontWeight: 700, fontSize: 14, cursor: "pointer" }}>
                {d === "LONG" ? "↗ LONG" : "↘ SHORT"}
              </button>
            ))}
          </div>
        </div>
        {[
          { label: "Entry Price", key: "entry" },
          { label: "Exit Price", key: "exit" },
          { label: "Position Size", key: "size" },
          { label: "P&L ($)", key: "pnl" },
        ].map(f => (
          <div key={f.key} style={{ marginBottom: 14 }}>
            <label style={{ color: "#888", fontSize: 11, letterSpacing: 1, display: "block", marginBottom: 4 }}>{f.label.toUpperCase()}</label>
            <input type="number" step="any" value={form[f.key]} onChange={e => setForm({ ...form, [f.key]: e.target.value })}
              placeholder={f.key === "pnl" ? "e.g. 45 or -30" : ""}
              style={{ width: "100%", background: "#1a1a1a", border: "1px solid #333", borderRadius: 10, color: "#fff", padding: "11px 14px", fontSize: 15, boxSizing: "border-box" }} />
          </div>
        ))}
        <div style={{ marginBottom: 20 }}>
          <label style={{ color: "#888", fontSize: 11, letterSpacing: 1, display: "block", marginBottom: 4 }}>NOTES</label>
          <textarea value={form.notes} onChange={e => setForm({ ...form, notes: e.target.value })} rows={3}
            style={{ width: "100%", background: "#1a1a1a", border: "1px solid #333", borderRadius: 10, color: "#fff", padding: "11px 14px", fontSize: 14, boxSizing: "border-box", resize: "none" }} />
        </div>
        <button onClick={saveTrade}
          style={{ width: "100%", background: "#4ade80", color: "#000", borderRadius: 12, border: "none", padding: "15px 0", fontSize: 16, fontWeight: 800, cursor: "pointer", letterSpacing: 0.5 }}>
          {editingTrade ? "Save Changes" : "Add Trade"}
        </button>
      </div>
    );
  }

  return (
    <div style={{ background: "#0a0a0a", minHeight: "100vh", fontFamily: "'DM Sans', 'Segoe UI', sans-serif", color: "#fff", maxWidth: 480, margin: "0 auto" }}>
      {/* Header */}
      <div style={{ padding: "20px 18px 0", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <div style={{ width: 36, height: 36, background: "#4ade80", borderRadius: 10, display: "flex", alignItems: "center", justifyContent: "center" }}>
            <span style={{ color: "#000", fontWeight: 900, fontSize: 14 }}>TT</span>
          </div>
          <span style={{ fontWeight: 800, fontSize: 18, letterSpacing: -0.5 }}>Trade Trakr</span>
        </div>
        {(view === "dashboard" || view === "log") && (
          <button onClick={openAdd} style={{ background: "#4ade80", color: "#000", border: "none", borderRadius: 10, padding: "8px 16px", fontWeight: 700, fontSize: 14, cursor: "pointer" }}>
            + New
          </button>
        )}
      </div>

      {/* Nav */}
      {(view === "dashboard" || view === "log") && (
        <div style={{ display: "flex", gap: 8, padding: "16px 18px 0" }}>
          {["dashboard","log"].map(v => (
            <button key={v} onClick={() => setView(v)}
              style={{ flex: 1, padding: "10px 0", borderRadius: 10, border: "none", background: view === v ? "#4ade80" : "#1a1a1a", color: view === v ? "#000" : "#888", fontWeight: 700, fontSize: 14, cursor: "pointer", textTransform: "capitalize" }}>
              {v === "dashboard" ? "📊 Dashboard" : "📋 Trade Log"}
            </button>
          ))}
        </div>
      )}

      <div style={{ padding: "18px 18px 100px" }}>
        {/* FORM VIEWS */}
        {(view === "add" || view === "edit") && renderForm()}

        {/* DASHBOARD */}
        {view === "dashboard" && (
          <>
            {/* Stat Cards */}
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginBottom: 14 }}>
              {[
                { label: "TOTAL P&L", value: formatCurrency(stats.totalPnl), color: stats.totalPnl >= 0 ? "#4ade80" : "#ef4444" },
                { label: "WIN RATE", value: stats.winRate + "%", color: "#4ade80" },
                { label: "PROFIT FACTOR", value: stats.profitFactor, color: "#4ade80" },
                { label: "TOTAL TRADES", value: stats.total, color: "#fff" },
              ].map(s => (
                <div key={s.label} style={{ background: "#111", border: "1px solid #1e1e1e", borderRadius: 14, padding: "16px 14px" }}>
                  <div style={{ color: "#666", fontSize: 10, letterSpacing: 1.5, marginBottom: 6 }}>{s.label}</div>
                  <div style={{ color: s.color, fontSize: 22, fontWeight: 800 }}>{s.value}</div>
                </div>
              ))}
            </div>

            {/* Equity Chart */}
            <div style={{ background: "#111", border: "1px solid #1e1e1e", borderRadius: 16, padding: "18px 10px 10px", marginBottom: 14 }}>
              <div style={{ color: "#fff", fontSize: 14, fontWeight: 700, marginBottom: 12, paddingLeft: 8 }}>Account Growth</div>
              {equityCurve.length > 0 ? (
                <ResponsiveContainer width="100%" height={160}>
                  <LineChart data={equityCurve} margin={{ left: -10, right: 10 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e1e1e" />
                    <XAxis dataKey="date" tick={{ fill: "#555", fontSize: 10 }} tickLine={false} axisLine={false}
                      tickFormatter={v => v.slice(5)} />
                    <YAxis tick={{ fill: "#555", fontSize: 10 }} tickLine={false} axisLine={false} />
                    <ReferenceLine y={0} stroke="#333" strokeDasharray="4 4" />
                    <Tooltip content={<CustomTooltip />} />
                    <Line type="monotone" dataKey="pnl" stroke="#4ade80" strokeWidth={2.5} dot={false} activeDot={{ r: 5, fill: "#4ade80" }} />
                  </LineChart>
                </ResponsiveContainer>
              ) : (
                <div style={{ color: "#444", textAlign: "center", padding: 40, fontSize: 13 }}>No trades yet</div>
              )}
            </div>

            {/* Calendar */}
            <div style={{ background: "#111", border: "1px solid #1e1e1e", borderRadius: 16, padding: 16, marginBottom: 14 }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 14 }}>
                <button onClick={() => setCalMonth(m => {
                  let nm = m.month - 1, ny = m.year;
                  if (nm < 0) { nm = 11; ny--; }
                  return { year: ny, month: nm };
                })} style={{ background: "none", border: "none", color: "#4ade80", fontSize: 20, cursor: "pointer" }}>‹</button>
                <span style={{ color: "#fff", fontWeight: 700, fontSize: 15 }}>{MONTH_NAMES[calMonth.month]} {calMonth.year}</span>
                <button onClick={() => setCalMonth(m => {
                  let nm = m.month + 1, ny = m.year;
                  if (nm > 11) { nm = 0; ny++; }
                  return { year: ny, month: nm };
                })} style={{ background: "none", border: "none", color: "#4ade80", fontSize: 20, cursor: "pointer" }}>›</button>
              </div>
              {renderCalendar()}
            </div>

            {/* Monthly summary */}
            <div style={{ background: "#111", border: "1px solid #1e1e1e", borderRadius: 16, padding: 18 }}>
              <div style={{ color: "#fff", fontWeight: 700, fontSize: 15, marginBottom: 14 }}>Monthly Summary</div>
              {[
                { label: "Win Rate", value: stats.winRate + "%" },
                { label: "Profit Factor", value: stats.profitFactor },
                { label: "Wins", value: stats.wins },
                { label: "Losses", value: stats.losses },
              ].map(s => (
                <div key={s.label} style={{ display: "flex", justifyContent: "space-between", padding: "10px 0", borderBottom: "1px solid #1e1e1e" }}>
                  <span style={{ color: "#888", fontSize: 13 }}>{s.label}</span>
                  <span style={{ color: "#4ade80", fontWeight: 700, fontSize: 14 }}>{s.value}</span>
                </div>
              ))}
            </div>
          </>
        )}

        {/* TRADE LOG */}
        {view === "log" && (
          <>
            <div style={{ display: "flex", gap: 8, marginBottom: 14 }}>
              {["ALL","LONG","SHORT"].map(d => (
                <button key={d} onClick={() => setFilterDir(d)}
                  style={{ padding: "8px 16px", borderRadius: 20, border: "1px solid " + (filterDir === d ? "#4ade80" : "#333"),
                    background: filterDir === d ? "rgba(74,222,128,0.12)" : "transparent",
                    color: filterDir === d ? "#4ade80" : "#888", fontWeight: 600, fontSize: 13, cursor: "pointer" }}>
                  {d}
                </button>
              ))}
            </div>
            {filteredTrades.length === 0 && (
              <div style={{ textAlign: "center", color: "#444", padding: 40 }}>No trades yet. Add your first trade!</div>
            )}
            {filteredTrades.map(t => (
              <div key={t.id} style={{ background: "#111", border: "1px solid #1e1e1e", borderRadius: 16, padding: 16, marginBottom: 10 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                  <div>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
                      <span style={{ fontWeight: 800, fontSize: 16 }}>{t.pair}</span>
                      <span style={{ fontSize: 12, fontWeight: 700, color: t.direction === "LONG" ? "#4ade80" : "#ef4444",
                        background: t.direction === "LONG" ? "rgba(74,222,128,0.12)" : "rgba(239,68,68,0.12)",
                        borderRadius: 6, padding: "2px 8px" }}>
                        {t.direction === "LONG" ? "↗" : "↘"} {t.direction}
                      </span>
                    </div>
                    <div style={{ color: "#555", fontSize: 11 }}>{formatDate(t.date)} · {t.time}</div>
                    {t.notes && <div style={{ color: "#666", fontSize: 12, marginTop: 4 }}>{t.notes}</div>}
                  </div>
                  <div style={{ textAlign: "right" }}>
                    {t.pnl !== null && t.pnl !== undefined && t.pnl !== "" ? (
                      <div style={{ color: Number(t.pnl) >= 0 ? "#4ade80" : "#ef4444", fontWeight: 800, fontSize: 18 }}>
                        {formatCurrency(Number(t.pnl))}
                      </div>
                    ) : (
                      <div style={{ color: "#555", fontSize: 13 }}>Open</div>
                    )}
                    <div style={{ display: "flex", gap: 6, marginTop: 8, justifyContent: "flex-end" }}>
                      <button onClick={() => openEdit(t)}
                        style={{ background: "rgba(74,222,128,0.1)", border: "1px solid rgba(74,222,128,0.2)", color: "#4ade80", borderRadius: 8, padding: "5px 12px", fontSize: 12, cursor: "pointer", fontWeight: 600 }}>
                        Edit
                      </button>
                      <button onClick={() => deleteTrade(t.id)}
                        style={{ background: "rgba(239,68,68,0.1)", border: "1px solid rgba(239,68,68,0.2)", color: "#ef4444", borderRadius: 8, padding: "5px 12px", fontSize: 12, cursor: "pointer", fontWeight: 600 }}>
                        Del
                      </button>
                    </div>
                  </div>
                </div>
                <div style={{ display: "flex", gap: 16, marginTop: 10, paddingTop: 10, borderTop: "1px solid #1a1a1a" }}>
                  {[
                    { l: "Entry", v: t.entry },
                    { l: "Exit", v: t.exit },
                    { l: "Size", v: t.size },
                  ].map(f => (
                    <div key={f.l}>
                      <div style={{ color: "#555", fontSize: 10, letterSpacing: 1 }}>{f.l.toUpperCase()}</div>
                      <div style={{ color: "#ccc", fontSize: 13, fontWeight: 600 }}>{f.v || "—"}</div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </>
        )}
      </div>
    </div>
  );
}
