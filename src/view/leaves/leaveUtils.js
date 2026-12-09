export const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

const pad = (n) => String(n).padStart(2, "0");

// 'YYYY-MM-DD...' -> '04-Dec-2026' (string based, avoids timezone shifts)
export const fmtDate = (d) => {
    if (!d) return "";
    const [y, m, day] = String(d).slice(0, 10).split("-");
    if (!y || !m || !day) return "";
    return `${day}-${MONTHS[Number(m) - 1]}-${y}`;
};

export const dayName = (d) => {
    const [y, m, day] = String(d).slice(0, 10).split("-").map(Number);
    return DAYS[new Date(y, m - 1, day).getDay()];
};

export const toISO = (dt = new Date()) => `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}`;
export const todayISO = () => toISO(new Date());
export const firstOfYearISO = () => `${new Date().getFullYear()}-01-01`;
export const currentMonthISO = () => todayISO().slice(0, 7);

export const yearOptions = () => {
    const y = new Date().getFullYear();
    return [y - 5, y - 4, y - 3, y - 2, y - 1, y, y + 1];
};

// number of calendar days between two ISO dates (inclusive)
export const daysInclusive = (s, e) => {
    const a = new Date(s), b = new Date(e);
    return Math.round((b - a) / 86400000) + 1;
};

export const onlyNumber = (v) => String(v).replace(/[^0-9.]/g, "");