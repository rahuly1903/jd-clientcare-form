require("dotenv").config();

const express = require("express");
const cors = require("cors");
const mongoose = require("mongoose");
const nodemailer = require("nodemailer");
const FormData = require("./models/formData");
const HighJewelryForm = require("./models/highJewelryForm");

const app = express();
const port = process.env.PORT || 4000;

mongoose
  .connect(process.env.MONGODB_URI, { dbName: process.env.DB_NAME })
  .then(() => console.log("MongoDB connected"))
  .catch((err) => console.error("MongoDB connection error:", err));

const SENDER = process.env.SENDER || "clientcare@jeandousset.com";
const RECEIVER = process.env.RECEIVER || "clientcare@jeandousset.com";
const CC = process.env.CC || "suraj.bakshi@renaissanceglobal.com";
const DEFAULT_ORIGINS = [
  "https://jeandousset.com",
  "https://www.jeandousset.com",
];
const ALLOWED_ORIGINS = (process.env.ALLOWED_ORIGINS || DEFAULT_ORIGINS.join(","))
  .split(",")
  .map((origin) => origin.trim().replace(/\/$/, ""))
  .filter(Boolean);

const SALES_ADVISOR_EMAILS = {
  Jessica: "jessica@jeandousset.com",
  Sara: "sara@jeandousset.com",
  Kadidja: "kadidja@jeandousset.com",
  Courtney: "courtney@jeandousset.com",
  Jordan: "jordan@jeandousset.com",
  Kristy: "kristy@jeandousset.com",
  Dylan: "dylan@jeandousset.com",
  Lilie: "lilia@jeandousset.com",
  Jane: "jane@jeandousset.com",
  Charman: "charman@jeandousset.com",
  Chanda: "chanda@jeandousset.com",
  Yorlan: "yorlan@jeandousset.com",
  Alexandra: "alexandra@jeandousset.com",
};

const STORES = [
  "Westfield Valley Fair",
  "West Hollywood",
  "Soho NY Store",
];

const HIGH_JEWELRY_STATES = [
  "Alabama",
  "Alaska",
  "Arizona",
  "Arkansas",
  "California",
  "Colorado",
  "Connecticut",
  "Delaware",
  "District of Columbia",
  "Florida",
  "Georgia",
  "Hawaii",
  "Idaho",
  "Illinois",
  "Indiana",
  "Iowa",
  "Kansas",
  "Kentucky",
  "Louisiana",
  "Maine",
  "Maryland",
  "Massachusetts",
  "Michigan",
  "Minnesota",
  "Mississippi",
  "Missouri",
  "Montana",
  "Nebraska",
  "Nevada",
  "New Hampshire",
  "New Jersey",
  "New Mexico",
  "New York",
  "North Carolina",
  "North Dakota",
  "Ohio",
  "Oklahoma",
  "Oregon",
  "Pennsylvania",
  "Rhode Island",
  "South Carolina",
  "South Dakota",
  "Tennessee",
  "Texas",
  "Utah",
  "Vermont",
  "Virginia",
  "Washington",
  "West Virginia",
  "Wisconsin",
  "Wyoming",
];

const VIEWING_PREFERENCES = ["At Home", "At Showroom"];

const HIGH_JEWELRY_LABELS = {
  fullName: "Full name",
  email: "Email address",
  phone: "Phone number",
  state: "State",
  viewingPreference: "Viewing preference",
};

const FIELD_LABELS = {
  salesAdvisor: "Sales Advisor",
  store: "Store",
  name: "Name",
  phone: "Phone",
  email: "Email",
  productNames: "Product Name(s)",
  variants: "Variant(s)",
  metal: "Precious Metal",
  ringSizes: "Ring Sizes",
  occasion: "Occasion / Timeline",
  favorites: "Favorites",
  notes: "Notes",
};

app.use(express.urlencoded({ extended: false, limit: "1mb" }));
app.use(express.json({ limit: "1mb" }));
app.use(
  cors({
    origin(origin, callback) {
      if (!origin) {
        callback(null, false);
        return;
      }
      if (isAllowedOrigin(origin)) {
        callback(null, true);
        return;
      }
      callback(new Error("Origin not allowed"));
    },
    methods: ["GET", "POST", "OPTIONS"],
    allowedHeaders: ["Content-Type"],
    optionsSuccessStatus: 200,
  })
);

const transporter = nodemailer.createTransport({
  host: "smtp.gmail.com",
  port: 465,
  secure: true,
  auth: {
    user: SENDER,
    pass: process.env.PASSWORD,
  },
});

function normalizeOrigin(value) {
  if (!value) return "";
  try {
    return new URL(value).origin;
  } catch (error) {
    return "";
  }
}

function isAllowedOrigin(value) {
  const origin = normalizeOrigin(value);
  return Boolean(origin) && ALLOWED_ORIGINS.includes(origin);
}

function requestOrigin(req) {
  return req.get("origin") || req.get("referer") || "";
}

function requireJeanDoussetOrigin(req, res, next) {
  const origin = requestOrigin(req);
  if (!isAllowedOrigin(origin)) {
    res.status(403).json({
      ok: false,
      msg: "Requests are only accepted from https://jeandousset.com/",
    });
    return;
  }
  next();
}

function trimValue(value) {
  return typeof value === "string" ? value.trim() : "";
}

function resolveSalesAdvisor(value) {
  const raw = trimValue(value);
  if (!raw) return null;

  const entries = Object.entries(SALES_ADVISOR_EMAILS);
  const lower = raw.toLowerCase();
  const exact = entries.find(([name]) => name.toLowerCase() === lower);
  if (exact) {
    return { name: exact[0], email: exact[1] };
  }

  const firstName = lower.split(/\s+/)[0];
  const byFirstName = entries.find(([name]) => name.toLowerCase() === firstName);
  if (byFirstName) {
    return { name: byFirstName[0], email: byFirstName[1] };
  }

  return null;
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function pickFormData(body) {
  return {
    salesAdvisor: trimValue(body.salesAdvisor || body["Select Sales Advisor"]),
    store: trimValue(body.store || body["Select Store"] || body["Select  Store"]),
    name: trimValue(body.name),
    phone: trimValue(body.phone),
    email: trimValue(body.email),
    productNames: trimValue(body.productNames || body["product-field"]),
    variants: trimValue(body.variants || body.variant),
    metal: trimValue(body.metal),
    ringSizes: trimValue(body.ringSizes || body["ring-size"]),
    occasion: trimValue(body.occasion),
    favorites: trimValue(body.favorites),
    notes: trimValue(body.notes),
  };
}

function validateForm(data) {
  const errors = [];

  if (!data.salesAdvisor) {
    errors.push("Please select a sales advisor.");
  } else if (!resolveSalesAdvisor(data.salesAdvisor)) {
    errors.push("Please select a valid sales advisor.");
  }

  if (!data.store) {
    errors.push("Please select a store.");
  } else if (!STORES.includes(data.store)) {
    errors.push("Please select a valid store.");
  }

  return errors;
}

function buildEmailHtml(data) {
  const rows = Object.keys(FIELD_LABELS)
    .map((key) => {
      const value = data[key] ? escapeHtml(data[key]).replace(/\n/g, "<br>") : "—";
      return `<tr>
        <td style="padding:8px 12px;border-bottom:1px solid #eee;font-weight:600;vertical-align:top;white-space:nowrap;">${FIELD_LABELS[key]}</td>
        <td style="padding:8px 12px;border-bottom:1px solid #eee;">${value}</td>
      </tr>`;
    })
    .join("");

  return `
    <div style="font-family:Arial,sans-serif;color:#222;max-width:640px;">
      <h2 style="margin:0 0 16px;">New Sales Collateral Request</h2>
      <table style="border-collapse:collapse;width:100%;font-size:14px;">
        ${rows}
      </table>
    </div>
  `;
}

app.get("/", (req, res) => {
  res.json({ msg: "JD Client Care form API" });
});

app.get("/api/v1/sales-collateral", requireJeanDoussetOrigin, async (req, res) => {
  if (!process.env.MONGODB_URI || !process.env.DB_NAME) {
    res.status(500).json({ ok: false, msg: "Database is not configured." });
    return;
  }

  try {
    const submissions = await FormData.find({}).sort({ createdAt: -1 }).lean();
    res.json({
      ok: true,
      count: submissions.length,
      data: submissions,
    });
  } catch (error) {
    console.error("Sales collateral fetch error:", error);
    res.status(500).json({ ok: false, msg: "Error loading form data" });
  }
});

app.post("/api/v1/sales-collateral", requireJeanDoussetOrigin, async (req, res) => {
  const data = pickFormData(req.body || {});
  // console.log(data);
  const errors = validateForm(data);

  if (errors.length) {
    res.status(400).json({ ok: false, msg: errors[0], errors });
    return;
  }

  if (!process.env.PASSWORD) {
    res.status(500).json({ ok: false, msg: "Mailer is not configured." });
    return;
  }

  if (!process.env.MONGODB_URI || !process.env.DB_NAME) {
    res.status(500).json({ ok: false, msg: "Database is not configured." });
    return;
  }

  const clientName = data.name || "New client";
  const advisor = resolveSalesAdvisor(data.salesAdvisor);
  const recipients = [RECEIVER];
  const advisorEmail = advisor && advisor.email;

  if (advisorEmail && advisorEmail.toLowerCase() !== RECEIVER.toLowerCase()) {
    recipients.push(advisorEmail);
  }

  const mailOptions = {
    from: SENDER,
    to: recipients.join(", "),
    cc: CC,
    subject: `Sales Collateral — ${data.salesAdvisor} / ${data.store} — ${clientName}`,
    html: buildEmailHtml(data),
  };

  try {
    await new FormData({
      formData: data,
      formType: "sales-collateral",
    }).save();
  } catch (error) {
    console.error("Sales collateral save error:", error);
    res.status(500).json({ ok: false, msg: "Error saving form data" });
    return;
  }

  try {
    await transporter.sendMail(mailOptions);
    res.json({ ok: true, msg: "Mail sent successfully" });
  } catch (error) {
    console.error("Sales collateral mail error:", error);
    res.status(500).json({
      ok: false,
      msg: "Form data saved, but email failed to send",
    });
  }
});

function isValidEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) && value.length <= 254;
}

function isValidPhone(value) {
  if (!value) return true;
  if (value.length > 30) return false;
  const digits = value.replace(/\D/g, "");
  return digits.length >= 7 && digits.length <= 15 && /^[0-9+\-().\s]+$/.test(value);
}

function pickHighJewelryForm(body) {
  return {
    fullName: trimValue(body.fullName).slice(0, 120),
    email: trimValue(body.email).slice(0, 254),
    phone: trimValue(body.phone).slice(0, 30),
    state: trimValue(body.state),
    viewingPreference: trimValue(body.viewingPreference),
  };
}

function validateHighJewelryForm(data) {
  const errors = [];

  if (!data.fullName) {
    errors.push("Please enter your full name.");
  }

  if (!data.email) {
    errors.push("Please enter your email address.");
  } else if (!isValidEmail(data.email)) {
    errors.push("Please enter a valid email address.");
  }

  if (!isValidPhone(data.phone)) {
    errors.push("Please enter a valid phone number.");
  }

  if (!data.state) {
    errors.push("Please select a state.");
  } else if (!HIGH_JEWELRY_STATES.includes(data.state)) {
    errors.push("Please select a valid state.");
  }

  if (!data.viewingPreference) {
    errors.push("Please choose a viewing preference.");
  } else if (!VIEWING_PREFERENCES.includes(data.viewingPreference)) {
    errors.push("Please choose a valid viewing preference.");
  }

  return errors;
}

function buildHighJewelryEmailHtml(data) {
  const rows = Object.keys(HIGH_JEWELRY_LABELS)
    .map((key) => {
      const value = data[key] ? escapeHtml(data[key]) : "—";
      return `<tr>
        <td style="padding:8px 12px;border-bottom:1px solid #eee;font-weight:600;vertical-align:top;white-space:nowrap;">${HIGH_JEWELRY_LABELS[key]}</td>
        <td style="padding:8px 12px;border-bottom:1px solid #eee;">${value}</td>
      </tr>`;
    })
    .join("");

  return `
    <div style="font-family:Arial,sans-serif;color:#222;max-width:640px;">
      <h2 style="margin:0 0 16px;">High Jewelry Private Viewing</h2>
      <table style="border-collapse:collapse;width:100%;font-size:14px;">
        ${rows}
      </table>
    </div>
  `;
}

app.post("/api/v1/high-jewelry", requireJeanDoussetOrigin, async (req, res) => {
  const data = pickHighJewelryForm(req.body || {});
  const errors = validateHighJewelryForm(data);

  if (errors.length) {
    res.status(400).json({ ok: false, msg: errors[0], errors });
    return;
  }

  if (!process.env.PASSWORD) {
    res.status(500).json({ ok: false, msg: "Mailer is not configured." });
    return;
  }

  if (!process.env.MONGODB_URI || !process.env.DB_NAME) {
    res.status(500).json({ ok: false, msg: "Database is not configured." });
    return;
  }

  try {
    await new HighJewelryForm(data).save();
  } catch (error) {
    console.error("High jewelry form save error:", error);
    res.status(500).json({ ok: false, msg: "Error saving form data" });
    return;
  }

  try {
    await transporter.sendMail({
      from: SENDER,
      to: RECEIVER,
      subject: `High Jewelry Private Viewing — ${data.fullName}`,
      html: buildHighJewelryEmailHtml(data),
    });
    res.json({ ok: true, msg: "Mail sent successfully" });
  } catch (error) {
    console.error("High jewelry form mail error:", error);
    res.status(500).json({
      ok: false,
      msg: "Form data saved, but email failed to send",
    });
  }
});

app.use((err, req, res, next) => {
  if (err && err.message === "Origin not allowed") {
    res.status(403).json({
      ok: false,
      msg: "Requests are only accepted from https://jeandousset.com/",
    });
    return;
  }
  next(err);
});

app.listen(port, () => {
  console.log(`JD Client Care form API running on port ${port}`);
});
