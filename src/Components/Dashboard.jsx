import React, { useEffect, useMemo, useRef, useState } from "react";
import "../Components/Dashboard.css";

import goodOnion from "../assets/goodOnion.png";
import rottenOnion from "../assets/rottenOnion.png";

import dingSound from "../assets/sounds/ding.mp3";
import buzzSound from "../assets/sounds/buzz.mp3";
import alertSound from "../assets/sounds/alert.ogg";

import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  ResponsiveContainer,
  ReferenceLine,
} from "recharts";



const nowTime = () =>
  new Date().toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });

const clamp = (v, min, max) => Math.max(min, Math.min(max, v));

const playSound = (src, volume = 0.6) => {
  const a = new Audio(src);
  a.volume = volume;
  a.play().catch(() => {});
};


const CustomTooltip = ({ active, payload, metric, danger }) => {
  if (!active || !payload || !payload.length) return null;
  const value = payload[0].value;
  const isDanger = value > danger;
  const unit =
    metric === "temperature" ? "°C" : metric === "humidity" ? "%" : "ppm";
  return (
    <div className="tip">
      <div className="tip-row">
        <span className="tip-label">
          {metric[0].toUpperCase() + metric.slice(1)}:
        </span>
        <span className={`tip-value ${isDanger ? "danger" : "ok"}`}>
          {Math.round(value)} {unit} {isDanger ? "• DANGER" : "• Safe"}
        </span>
      </div>
    </div>
  );
};



export default function Dashboard() {
  
  const [clock, setClock] = useState(nowTime());
  useEffect(() => {
    const t = setInterval(() => setClock(nowTime()), 1000);
    return () => clearInterval(t);
  }, []);


  const initialBeds = useMemo(
    () =>
      Array.from({ length: 20 }, (_, i) => ({
        id: i + 1,
        status: "healthy",
        lastUpdate: new Date(),
      })),
    []
  );
  const [beds, setBeds] = useState(initialBeds);

  const [page, setPage] = useState(0);
  const bedsPerPage = 4;
  const totalPages = Math.ceil(beds.length / bedsPerPage);
  const pageBeds = beds.slice(page * bedsPerPage, page * bedsPerPage + bedsPerPage);

  const prevPage = () => setPage((p) => Math.max(0, p - 1));
  const nextPage = () => setPage((p) => Math.min(totalPages - 1, p + 1));

  const [notifications, setNotifications] = useState([]);
  const [flashNotifs, setFlashNotifs] = useState([]); // pulse on new
  const notifRef = useRef(null);
  useEffect(() => {
    if (notifRef.current) notifRef.current.scrollTop = 0;
  }, [notifications]);

  const pushNotif = (text, type = "info") => {
    const id = Date.now() + Math.random();
    setNotifications((n) => [{ id, ts: nowTime(), text, type }, ...n]);
    setFlashNotifs((f) => [...f, id]);
    setTimeout(
      () => setFlashNotifs((f) => f.filter((x) => x !== id)),
      1000
    );
  };

 
  const [flashBeds, setFlashBeds] = useState({ red: [], green: [] });

 
  const [fans, setFans] = useState({ topLeft: false, bottomRight: false });
  
  const [fanOverride, setFanOverride] = useState(null);

  const setFansAuto = (on) => {
    if (fanOverride !== null) return; 
    setFans({ topLeft: on, bottomRight: on });
  };

  const setFansManual = (mode) => {
    
    setFanOverride(mode);
    if (mode === null) {
      pushNotif("Fans back to AUTO mode", "info");
      return;
    }
    const on = mode === "on";
    setFans({ topLeft: on, bottomRight: on });
    pushNotif(`Fans set ${on ? "ON" : "OFF"} (Manual)`, on ? "ok" : "alert");
  };

 
  const [metric, setMetric] = useState("temperature");
  const [series, setSeries] = useState(seedSeries("temperature"));

  function seedSeries(kind) {
    const base = kind === "temperature" ? 30 : kind === "humidity" ? 60 : 250;
    return Array.from({ length: 30 }, (_, i) => ({
      t: i - 29,
      v: base + (Math.random() - 0.5) * 2,
    }));
  }

  useEffect(() => {
    // reseed when switching metric
    setSeries(seedSeries(metric));
  }, [metric]);

  
  useEffect(() => {
    const id = setInterval(() => {
      setSeries((s) => {
        const last = s[s.length - 1];
        const drift =
          metric === "temperature"
            ? (Math.random() - 0.5) * 0.8
            : metric === "humidity"
            ? (Math.random() - 0.5) * 1.6
            : (Math.random() - 0.5) * 7;
        const next = { t: last.t + 1, v: clamp(last.v + drift, 0, 500) };
        return [...s.slice(1), next];
      });
    }, 400);
    return () => clearInterval(id);
  }, [metric]);

  
  useEffect(() => {
    const id = setInterval(() => {
      const idx = Math.floor(Math.random() * beds.length);
      const current = series[series.length - 1]?.v ?? 0;
      const risky =
        (metric === "temperature" && current > 35) ||
        (metric === "humidity" && current > 70) ||
        (metric === "gas" && current > 400);

      setBeds((prev) => {
        const copy = [...prev];
        const bed = copy[idx];
        if (!bed) return copy;

        const chance = risky ? 0.6 : 0.2;
        if (Math.random() < chance) {
          const newStatus = bed.status === "healthy" ? "spoiled" : "healthy";

          
          if (newStatus === "spoiled") {
            playSound(buzzSound, 0.7);
            setFlashBeds((f) => ({ ...f, red: [...f.red, bed.id] }));
            setTimeout(
              () =>
                setFlashBeds((f) => ({
                  ...f,
                  red: f.red.filter((x) => x !== bed.id),
                })),
              900
            );
          } else {
            playSound(dingSound, 0.7);
            setFlashBeds((f) => ({ ...f, green: [...f.green, bed.id] }));
            setTimeout(
              () =>
                setFlashBeds((f) => ({
                  ...f,
                  green: f.green.filter((x) => x !== bed.id),
                })),
              900
            );
          }

          copy[idx] = { ...bed, status: newStatus, lastUpdate: new Date() };
          pushNotif(
            newStatus === "spoiled"
              ? `⚠ Rotten onion detected in Bed ${bed.id}`
              : `✔ Bed ${bed.id} recovered to Healthy`,
            newStatus === "spoiled" ? "alert" : "ok"
          );
        }
        return copy;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [series, metric, beds.length]);

  
  const danger =
    metric === "temperature" ? 35 : metric === "humidity" ? 70 : 400;
  useEffect(() => {
    const val = series[series.length - 1]?.v ?? 0;
    const exceed = val > danger;

    if (fanOverride === null) {
      if (exceed) {
        if (!fans.topLeft || !fans.bottomRight) {
          playSound(alertSound, 0.55);
          pushNotif(
            `⚠ High ${metric} (${Math.round(val)}) → Fans activated`,
            "alert"
          );
        }
        setFansAuto(true);
      } else {
        if (fans.topLeft || fans.bottomRight) {
          pushNotif(`✔ ${metric} normal → Fans deactivated`, "ok");
        }
        setFansAuto(false);
      }
    }
    
  }, [series]); 

  /* colors */
  const lineColor =
    metric === "temperature" ? "#3b82f6" : metric === "humidity" ? "#22c55e" : "#a855f7";

 

  return (
    <div className="dash">
      {/* top bar */}
      <div className="topbar">
        <div className="title">🌱 GreenShelf Dashboard</div>
        <div className="topbar-right">
          <div className="clock">{clock}</div>
          <div className="sys-status">
            <span className="dot" /> Live
          </div>
        </div>
      </div>

      <div className="main-area">
        
        <section className="card beds-card">
          <div className="card-header">
            <h2>Matrix Bed Overview</h2>
            <div className="pager">
              <button onClick={prevPage} disabled={page === 0}>
                ◀ Prev
              </button>
              <span>
                Page {page + 1} / {totalPages}
              </span>
              <button onClick={nextPage} disabled={page === totalPages - 1}>
                Next ▶
              </button>
            </div>
          </div>

          <div className="beds-grid">
            {pageBeds.map((b) => (
              <div
                key={b.id}
                className={[
                  "bed",
                  b.status === "healthy" ? "healthy" : "spoiled",
                  flashBeds.red.includes(b.id) ? "flash-red" : "",
                  flashBeds.green.includes(b.id) ? "flash-green" : "",
                ].join(" ")}
              >
                <img
                  src={b.status === "healthy" ? goodOnion : rottenOnion}
                  alt={`Bed ${b.id}`}
                  className="bed-img"
                />
                <div className="bed-title">Bed {b.id}</div>
                <div>
                  Status:{" "}
                  {b.status === "healthy" ? "Healthy ✅" : "Spoiled ❌"}
                </div>
                <div>
                  Rod Motor:{" "}
                  {fans.topLeft || fans.bottomRight ? "Active" : "Inactive"}
                </div>
                <div className="bed-time">
                  Updated: {b.lastUpdate.toLocaleTimeString()}
                </div>
              </div>
            ))}
          </div>
        </section>

        
        <aside className="card notif-card">
          <div className="card-header">
            <h2>Notifications</h2>
          </div>

          <div className="notif-list" ref={notifRef}>
            {notifications.map((n) => (
              <div
                key={n.id}
                className={[
                  "notif",
                  n.type,
                  "aging",
                  flashNotifs.includes(n.id) ? "notif-flash" : "",
                ].join(" ")}
              >
                <div>{n.text}</div>
                <div className="notif-time">{n.ts}</div>
              </div>
            ))}
          </div>

          <div className="fans-container">
            <h3>Fans</h3>
            <div className={`fan ${fans.topLeft ? "on" : "off"}`}>
              Top-Left: {fans.topLeft ? "ON 🟢" : "OFF 🔴"}
            </div>
            <div className={`fan ${fans.bottomRight ? "on" : "off"}`}>
              Bottom-Right: {fans.bottomRight ? "ON 🟢" : "OFF 🔴"}
            </div>

            <div className="fan-controls">
              <button
                className={fanOverride === "on" ? "active" : ""}
                onClick={() => setFansManual("on")}
              >
                Force ON
              </button>
              <button
                className={fanOverride === "off" ? "active" : ""}
                onClick={() => setFansManual("off")}
              >
                Force OFF
              </button>
              <button
                className={fanOverride === null ? "active" : ""}
                onClick={() => setFansManual(null)}
              >
                AUTO
              </button>
            </div>
          </div>
        </aside>
      </div>

      
      <section className="card chart-card">
        <div className="card-header">
          <h2>Live Sensor Graph</h2>
          <div className="metric-switch">
            <button
              className={metric === "temperature" ? "active" : ""}
              onClick={() => setMetric("temperature")}
            >
              Temperature
            </button>
            <button
              className={metric === "humidity" ? "active" : ""}
              onClick={() => setMetric("humidity")}
            >
              Humidity
            </button>
            <button
              className={metric === "gas" ? "active" : ""}
              onClick={() => setMetric("gas")}
            >
              Gas
            </button>
          </div>
        </div>

        <div className="chart-wrap">
          <ResponsiveContainer width="100%" height={280}>
            <LineChart
              data={series.map((d) => ({ name: d.t, value: d.v }))}
              margin={{ top: 10, right: 20, left: 0, bottom: 10 }}
            >
              <CartesianGrid stroke="#eee" />
              <XAxis dataKey="name" tick={false} />
              <YAxis />
              <Tooltip
                content={<CustomTooltip metric={metric} danger={danger} />}
              />
              <Line
                type="monotone"
                dataKey="value"
                stroke={
                  series[series.length - 1]?.v > danger ? "#ef4444" : lineColor
                }
                strokeWidth={2.5}
                dot={false}
                isAnimationActive={false}
              />
              <ReferenceLine
                y={danger}
                stroke="#ef4444"
                strokeDasharray="4 4"
                label={{
                  value: `Danger: ${danger}`,
                  position: "insideTopRight",
                  fill: "#ef4444",
                  fontSize: 12,
                }}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </section>
    </div>
  );
}
