import React, { useEffect, useState } from "react";
import Layout from "../layout";
import axios from "../services/api";
import {
  Grid,
  Box,
  Typography,
  TextField,
  Button,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Snackbar,
  Alert,
  Checkbox,
} from "@mui/material";
import { useNavigate, useParams } from "react-router-dom";
import "../assets/styles/createNewUser.css";
import CommonAppSelect from "../utils/CommonAppSelect";
import profile from "../assets/images/profile.jpg";
import { AdapterDayjs } from "@mui/x-date-pickers/AdapterDayjs";
import { LocalizationProvider } from "@mui/x-date-pickers/LocalizationProvider";
import { DatePicker } from "@mui/x-date-pickers/DatePicker";
import dayjs from "dayjs";
import { FaThumbsUp, FaThumbsDown } from "react-icons/fa";
import { jwtDecode } from "jwt-decode";
import ConfirmationDialog from "../utils/confirmDialog";
import usePageTitle from "../services/usePageTitle";

// master_label_mas.master_id for "Users"
const USER_MASTER_ID = 1;

// 0 = no territory fields, 1 = Zone, 2 = Region, 3 = Area, 5 = down to Beat
const TYPE_LEVEL = {
  1: 0, // Business Head
  2: 0, // Super Admin
  3: 0, // Admin
  13: 1, // Regional Head
  17: 1, // Marketing Managers
  14: 2, // Country Head
  15: 3, // Line Managers
  6: 5, // Med Rep
  8: 5, // KAM
  10: 5, // Merchandiser
  11: 5, // Retail Sales Officer
};
const getLevel = (typeId) => TYPE_LEVEL[Number(typeId)] ?? 0;

// Report To Type rules: user type -> allowed "Report To" user types
// "ALL" = every type, { except: [...] } = every type except those
const HO_TYPES = [1, 2, 3, 4, 12];
const MKT_TYPES = [...HO_TYPES, 5, 17];
const REPORT_TO_RULES = {
  1: HO_TYPES,
  2: HO_TYPES,
  3: HO_TYPES,
  4: HO_TYPES,
  5: MKT_TYPES,
  17: MKT_TYPES,
  7: { except: [9, 11] },
  12: [1, 2, 3, 4],
  9: "ALL",
  11: "ALL",
  6: { except: [9, 11] },
  8: { except: [9, 11] },
  10: { except: [9, 11] },
  15: [...MKT_TYPES, 13, 14, 15],
  16: [...MKT_TYPES, 13, 14, 15],
  14: [...MKT_TYPES, 13, 14],
  13: [...MKT_TYPES, 13],
};

const getReportToTypes = (typeId, allTypes) => {
  if (!typeId) return []; // no user type selected yet
  const rule = REPORT_TO_RULES[Number(typeId)];
  if (!rule || rule === "ALL") return allTypes; // "ALL", or a type with no rule
  if (Array.isArray(rule))
    return allTypes.filter((t) => rule.includes(Number(t.id)));
  return allTypes.filter((t) => !rule.except.includes(Number(t.id)));
};

// PHP addUsers.php: "Submission Rules" box is only for user type >= 6
const RULES_MIN_TYPE = 6;
// PHP addUsers.php: HCP / POS Call Rate only for these user types
const RATE_TYPES = [8, 9, 10];
// Coaching Submission Cutoff / Weekend Day / Lag Day / Coaching Target
// are hidden for these user types
const COACHING_HIDDEN_TYPES = [9, 11];

// PHP addUsers.php: shared option list for Plan Campaign, Plan VA's,
// Call Objective Type and Call Objective
const ENABLE_OPTIONS = [
  { id: "0", name: "Disabled(Invisible)" },
  { id: "1", name: "Enabled but Not Compulsory" },
  { id: "2", name: "Enabled and Compulsory" },
];

// Photo Media (PHP: rule_photo_type)
const PHOTO_MEDIA_OPTIONS = [
  { id: "0", name: "All" },
  { id: "1", name: "Camera" },
  { id: "2", name: "Gallery" },
];

// Account Creation (PHP: rule_add_account)
const ACCOUNT_CREATION_OPTIONS = [
  { id: "0", name: "Yes" },
  { id: "1", name: "No" },
];

// Event Rule (PHP: event_rule)
const EVENT_RULE_OPTIONS = [
  { id: "0", name: "No" },
  { id: "1", name: "Allowed One Month Back" },
];

// Team Rule (PHP: bu_stat)
const TEAM_RULE_OPTIONS = [
  { id: "0", name: "Open" },
  { id: "1", name: "Freeze" },
];

// Coaching Submission Cutoff — modelled on Report Submission Cutoff.
// If your backend stores rule_coaching with the old PHP values
// (2 = Day of Week, 4 = Allow Day Lag), change the options below and
// the two COACH_*_VALUE constants (e.g. "2" and "4").
const COACH_CUTOFF_OPTIONS = [
  { id: "0", name: "No Rules" },
  { id: "1", name: "Real Time" },
  { id: "2", name: "End of Day" },
  { id: "3", name: "End of the Week" },
  { id: "4", name: "End of the Month" },
  { id: "5", name: "Standard Lag Days" },
];
const COACH_WEEKEND_VALUE = "3"; // cutoff value that shows the weekend-day field
const COACH_LAG_VALUE = "5"; // cutoff value that shows the lag-day field

// Expense Submission Cutoff (PHP: exp_rule_id) — values taken from the PHP page.
// 3 shows the weekend-day field, 5 shows the lag-day field, 6 shows the date field.
const EXPENSE_CUTOFF_OPTIONS = [
  { id: "0", name: "No Rules" },
  { id: "1", name: "Real Time" },
  { id: "2", name: "End of Day" },
  { id: "3", name: "End of the Week" },
  { id: "4", name: "End of the Month" },
  { id: "5", name: "Standard Lag Days" },
  { id: "6", name: "Specific Current Month date for Prev. Month Expense" },
];

// The PHP page lets only user type 2, user type 12, or user type 3 with designation 3
// edit the Expense rules. Set this to true once you have confirmed that the login
// token (decoded below) carries `user_type` and `desig_id`; until then everyone can edit.
const RESTRICT_EXPENSE_EDIT = false;

function AddUser() {
  const navigate = useNavigate();
  const { userMainId } = useParams();
  let id = null;
  try {
    if (userMainId) id = Number(atob(userMainId));
  } catch (err) {
    console.error(err);
    id = null;
  }
  const [businessUnits, setBusinessUnits] = useState([]); // options
  const [selectedBU, setSelectedBU] = useState([]); // selected
  const [userTypes, setUserTypes] = useState([]);
  const [reportingTypes, setReportingTypes] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [designations, setDesignations] = useState([]);
  const [titles, setTitles] = useState([]);
  const [accStat, setAccStat] = useState(null);
  const [defaultBU, setDefaultBU] = useState("");
  const [selectedType, setSelectedType] = useState("");
  const [selectedDept, setSelectedDept] = useState("");
  const [selectedDesig, setSelectedDesig] = useState("");
  const [selectedTitle, setSelectedTitle] = useState("");
  const [selectedFile, setSelectedFile] = useState(null);

  const [employeeCode, setEmployeeCode] = useState("");
  const [fullName, setFullName] = useState("");
  const [lastName, setLastName] = useState("");
  const [mobileNum, setMobileNum] = useState("");
  const [dateOfBirth, setDateOfBirth] = useState("");
  const [dateOfJoin, setDateOfJoin] = useState("");
  const [email, setEmail] = useState("");
  const [address, setAddress] = useState("");

  const [hq, setHQ] = useState("");
  const [selectedRegions, setSelectedRegions] = useState([]);
  const [selectedReportType, setSelectedReportType] = useState("");

  const [reportToUsers, setReportToUsers] = useState([]);
  const [selectedReportTo, setSelectedReportTo] = useState("");

  // Direct Manager (dr_mgr_type / dr_mgr_id) — own state, separate from Reporting To
  const [drMgrType, setDrMgrType] = useState("");
  const [drMgrUsers, setDrMgrUsers] = useState([]);
  const [drMgrId, setDrMgrId] = useState("");

  const [userId, setUserId] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [webAccess, setWebAccess] = useState("yes");
  const [appAccess, setAppAccess] = useState("yes");
  const [previewImage, setPreviewImage] = useState(profile);
  const [fileName, setFileName] = useState("");

  const [appConfigStatus, setAppConfigStatus] = useState(0);
  const [lastWebLogin, setLastWebLogin] = useState("");
  const [lastAppLogin, setLastAppLogin] = useState("");
  const [appVersion, setAppVersion] = useState("");
  const [authKey, setAuthKey] = useState("");
  const [otp, setOtp] = useState("");

  const [delFlag, setDelFlag] = useState(0);
  const [accStatus, setAccStatus] = useState(0);
  const [relievingDate, setRelievingDate] = useState("");
  const [deactivateType, setDeactivateType] = useState("0");
  const [deactivateRemarks, setDeactivateRemarks] = useState("");
  const [openDeactivateDialog, setOpenDeactivateDialog] = useState(false);
  const [openSaveDialog, setOpenSaveDialog] = useState(false);

  const [useMobile, setUseMobile] = useState(false);
  const [useEmail, setUseEmail] = useState(false);
  const [userIdStat, setUserIdStat] = useState("");

  const [employeeType, setEmployeeType] = useState("");
  const [employeeStatus, setEmployeeStatus] = useState("");
  const [empTypes, setEmpTypes] = useState([]);
  const [empStatusList, setEmpStatusList] = useState([]);
  const [grossSalary, setGrossSalary] = useState("");

  const [otherRef, setOtherRef] = useState("");
  const [mngType, setMngType] = useState(0);
  const [showZone, setShowZone] = useState(false);
  const [showRegion, setShowRegion] = useState(false);
  const [showArea, setShowArea] = useState(false);
  const [showTerritory, setShowTerritory] = useState(false);
  const [showBeat, setShowBeat] = useState(false);

  const [zones, setZones] = useState([]);
  const [regions, setRegions] = useState([]);
  const [areas, setAreas] = useState([]);
  const [territories, setTerritories] = useState([]);
  const [beats, setBeats] = useState([]);

  const [selectedZones, setSelectedZones] = useState([]);
  const [selectedAreas, setSelectedAreas] = useState([]);
  const [selectedTerritories, setSelectedTerritories] = useState([]);
  const [selectedBeats, setSelectedBeats] = useState([]);

  const [planSubCutoff, setPlanSubCutoff] = useState("0");
  const [psDay, setPsDay] = useState("");
  const [planApproval, setPlanApproval] = useState("0");

  // ---- fields taken over from the PHP addUsers page (Excel table_column_name in comments) ----
  const [planResched, setPlanResched] = useState("0"); // rule_plan_reshed
  const [callObjType, setCallObjType] = useState("0"); // rule_call_obj_type
  const [callObj, setCallObj] = useState("0"); // rule_call_obj
  const [planCamp, setPlanCamp] = useState("0"); // rule_plan_camp
  const [planVa, setPlanVa] = useState("0"); // rule_plan_va
  const [eventInvAmt, setEventInvAmt] = useState("0"); // rule_inv_amt
  const [eventRoiAmt, setEventRoiAmt] = useState("0"); // rule_roi_amt
  const [photoMedia, setPhotoMedia] = useState("0"); // rule_photo_type
  const [accountCreation, setAccountCreation] = useState("0"); // rule_add_account
  const [eventRule, setEventRule] = useState("0"); // event_rule
  const [expCallCnt, setExpCallCnt] = useState(""); // exp_call_cnt
  const [teamRule, setTeamRule] = useState("0"); // bu_stat
  const [hcpRate, setHcpRate] = useState(""); // hcp_cl_rate
  const [posRate, setPosRate] = useState(""); // pos_cl_rate
  const [coachingTgt, setCoachingTgt] = useState(""); // coaching_tgt
  const [coachSubCutoff, setCoachSubCutoff] = useState("0"); // rule_coaching
  const [coachWeekend, setCoachWeekend] = useState(""); // rule_coaching_weekend
  const [coachRsDay, setCoachRsDay] = useState(""); // rule_coaching_lag
  // Expense rules (PHP defaults: cutoff 6, weekday 1, lag 1, date 5)
  const [expSubCutoff, setExpSubCutoff] = useState("6"); // exp_rule_id
  const [expWeekend, setExpWeekend] = useState("1"); // exp_rule_day
  const [expLagDay, setExpLagDay] = useState("1"); // exp_rule_lag
  const [expDate, setExpDate] = useState("5"); // exp_rule_dt

  const [repSubCutoff, setRepSubCutoff] = useState("0");
  const [weekend, setWeekend] = useState("");
  const [rsDay, setRsDay] = useState("");

  const [reportType, setReportType] = useState("0");
  const [dataMode, setDataMode] = useState("0");
  const [locationTracking, setLocationTracking] = useState("0");
  const [selfie, setSelfie] = useState("0");
  const [attendance, setAttendance] = useState("0");

  const [weeklyOff, setWeeklyOff] = useState(["1"]);
  const [weekDays, setWeekDays] = useState([]);
  const [flag, setFlag] = useState(0);
  const [oldProfileImage, setOldProfileImage] = useState("");
  const [existingPass, setExistingPass] = useState(null);
  const [sessionId, setSessionId] = useState(null);
  const [sessionUserType, setSessionUserType] = useState(null);
  const [sessionDesigId, setSessionDesigId] = useState(null);
  const [modifyLoading, setModifyLoading] = useState(false);

  /* ---------- snapshot of loaded user data, used to detect "no changes" ---------- */
  const [originalData, setOriginalData] = useState(null);

  const showPlanDay = ["3", "4"].includes(planSubCutoff);
  const showWeekend = repSubCutoff === "3";
  const showRsDay = repSubCutoff === "5";
  const showCoachWeekend = coachSubCutoff === COACH_WEEKEND_VALUE;
  const showCoachRsDay = coachSubCutoff === COACH_LAG_VALUE;
  const showExpWeekend = expSubCutoff === "3";
  const showExpLag = expSubCutoff === "5";
  const showExpDate = expSubCutoff === "6";
  const canEditExpense =
    !RESTRICT_EXPENSE_EDIT ||
    Number(sessionUserType) === 2 ||
    Number(sessionUserType) === 12 ||
    (Number(sessionUserType) === 3 && Number(sessionDesigId) === 3);

  // PHP rules: Submission Rules fields only for user type >= 6, rates only for 8 / 9 / 10
  const showRules = Number(selectedType) >= RULES_MIN_TYPE;
  const showRates = RATE_TYPES.includes(Number(selectedType));
  // Coaching fields are hidden for user types 9 and 11
  const showCoaching = !COACHING_HIDDEN_TYPES.includes(Number(selectedType));

  // ── dynamic field config from master_label_mas (master_id = 1) ──
  //    fieldConfig["First Name"] = { label, show, required }
  const [fieldConfig, setFieldConfig] = useState({});

  // true when the label is visible in master_label_mas
  const show = (key) => !!fieldConfig[key]?.show;
  // alias label from master_label_mas with a fallback
  const lbl = (key, fallback) => fieldConfig[key]?.label || fallback;
  // true when the label is visible AND flagged mandatory
  const req = (key) => !!fieldConfig[key]?.show && !!fieldConfig[key]?.required;

  // labels derived from masterPanel + master_label_mas alias, with fallbacks
  const userLabel = "Users"; // no "Users" module row in getmasterLabelMas
  const userTypeLabel = lbl("User Type", "User Type");
  const departmentLabel = lbl("Department", "Department");
  const zonelabel = lbl("Zone", "Zone");
  const regLabel = lbl("Region", "Region");
  const areaLabel = lbl("Area", "Area");
  const territoryLabel = lbl("Territory", "Territory");
  const desigLabel = lbl("Designation", "Designation");
  const businessLabel = lbl("Business Unit", "Business Unit");
  usePageTitle(`${userLabel} Master`);

  // ---------------- DYNAMIC FORM ----------------
  useEffect(() => {
    const loadDynamicForm = async () => {
      try {
        const res = await axios.post("/getmasterLabelMas", {
          moduletype: USER_MASTER_ID,
        });
        let config = {};
        (res.data?.data || []).forEach((item) => {
          config[String(item.label_name).trim()] = {
            label: String(item.alias_label_name || item.label_name).trim(),
            show: Number(item.label_stat) === 0,
            required: Number(item.mandatory_stat) === 1,
          };
        });
        setFieldConfig(config);
      } catch (err) {
        console.error(err);
      }
    };
    loadDynamicForm();
  }, []);

  useEffect(() => {
    const resolveAccStat = async () => {
      try {
        const res = await axios.post("/getAccStat", {
          menu_url: "Users/users_list",
        });

        const stat = res.data?.data?.acc_stat;
        if (stat !== null && stat !== undefined) {
          localStorage.setItem("acc_stat", stat);
          setAccStat(String(stat));
        }
      } catch (err) {
        console.log(err);
      }
    };

    resolveAccStat();
  }, []);

  useEffect(() => {
    if (!id && businessUnits.length === 1 && selectedBU.length === 0) {
      setSelectedBU([String(businessUnits[0].id)]);
    }
  }, [businessUnits]);

  useEffect(() => {
    if (showRsDay && !rsDay) {
      setRsDay(1);
    }
  }, [showRsDay]);

  useEffect(() => {
    if (showCoachRsDay && !coachRsDay) {
      setCoachRsDay(1);
    }
  }, [showCoachRsDay]);

  const [toast, setToast] = useState({
    open: false,
    message: "",
    severity: "success",
  });
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  const [errors, setErrors] = useState({});
  const [duplicateErrors, setDuplicateErrors] = useState({});

  const getBusinessUnit = async () => {
    try {
      const res = await axios.post("/bussUint");
      if (res.data.status === 200) setBusinessUnits(res.data.data);
    } catch (err) {
      console.error(
        "Business Unit API error:",
        err.response?.data || err.message,
      );
    }
  };

  const getUserTypes = async () => {
    try {
      const res = await axios.post("/getUserTypeMas");
      if (res.data.status === 200) {
        setUserTypes(res.data.data);
        return res.data.data;
      }
    } catch (err) {
      console.error("User Types API error:", err.response?.data || err.message);
    }
    return [];
  };

  const getReportingTypes = async () => {
  try {
    const res = await axios.post("/getReportingUsers");
    if (res.data.status === 200) setReportingTypes(res.data.data || []);
  } catch (err) {
    console.error(
      "Reporting Types API error:",
      err.response?.data || err.message,
    );
  }
};

  const getUserDropdown = async () => {
    try {
      const deptRes = await axios.post("/dept");
      const desigRes = await axios.post("/designation");
      const titleRes = await axios.post("/getTitle");

      setDepartments(deptRes.data.data || []);
      setDesignations(desigRes.data.data || []);
      setTitles(titleRes.data.data || []);
    } catch (err) {
      console.error("API ERROR:", err.response?.data || err.message);
    }
  };

  const getZoneMas = async () => {
    try {
      const res = await axios.post("/getZoneMasData");
      if (res.data.status === 200) {
        setZones(res.data.data || []);
      }
    } catch (err) {
      console.error(
        "Zone Master API error:",
        err.response?.data || err.message,
      );
    }
  };

  const getReportToUsers = async (typeId) => {
    try {
      const res = await axios.post("/get_repo_to_user", {
        usrtyp: String(typeId),
      });

      if (res.data.status === 200) {
        const formatted = (res.data.data || []).map((item) => ({
          ...item,
          full_name: `${item.first_name || ""} ${item.last_name || ""}`.trim(),
        }));

        setReportToUsers(formatted);
      } else {
        setReportToUsers([]);
      }
    } catch (err) {
      console.log("fetching get to user err", err);
    }
  };

  // Direct Manager users (same API as Reporting To, own state)
  const getDrMgrUsers = async (typeId) => {
    try {
      const res = await axios.post("/get_repo_to_user", {
        usrtyp: String(typeId),
      });

      if (res.data.status === 200) {
        const formatted = (res.data.data || []).map((item) => ({
          ...item,
          full_name: `${item.first_name || ""} ${item.last_name || ""}`.trim(),
        }));

        setDrMgrUsers(formatted);
      } else {
        setDrMgrUsers([]);
      }
    } catch (err) {
      console.log("fetching direct manager user err", err);
    }
  };

  const getEmpDropdowns = async () => {
    try {
      const typeRes = await axios.post("/getEmpType");
      const statusRes = await axios.post("/getEmpStatus");

      if (typeRes.data.status === 200) setEmpTypes(typeRes.data.data || []);
      if (statusRes.data.status === 200)
        setEmpStatusList(statusRes.data.data || []);
    } catch (err) {
      console.error(
        "Emp Dropdowns API error:",
        err.response?.data || err.message,
      );
    }
  };

  const getWeekDays = async () => {
    try {
      const res = await axios.post("/getWeekendMas");

      if (res.data.status === 200) {
        setWeekDays(res.data.data || []);
      }
    } catch (err) {
      console.error("WeekDays API error:", err);
    }
  };

  const getUserDetails = async (typesList = userTypes) => {
    try {
      const res = await axios.post("/userList", { userId: id });
      if (res.data.status === 200 && res.data.data?.length > 0) {
        const d = res.data.data[0];

        // Primary fields
        const buArr = d.b_unit ? d.b_unit.split(",") : [];
        const priBu = d.pri_bu ? String(d.pri_bu) : buArr[0] || "";
        setSelectedBU(buArr);
        setDefaultBU(priBu);
        await handleUserTypeChange(
          { target: { value: d.user_type } },
          typesList,
        );
        setSelectedDept(d.dep_id || "");
        setSelectedDesig(d.desig_id || "");
        setSelectedTitle(d.user_sal || "");

        setEmployeeCode(d.emp_code || "");
        setFullName(d.first_name || "");
        setLastName(d.last_name || "");
        setMobileNum(d.mob_no || "");
        setEmail(d.email_id || "");
        setAddress(d.user_addr || "");

        setOtherRef(d.user_ref || "");
        setDateOfJoin(
          d.emp_doj && d.emp_doj !== "1900-01-01T00:00:00.000Z"
            ? d.emp_doj.split("T")[0]
            : "",
        );

        setHQ(d.hq_name || "");
        setSelectedReportType(d.rep_to_type || "");
        setSelectedReportTo(d.repto_id || "");

        // Direct Manager (set after handleUserTypeChange, which resets them)
        setDrMgrType(d.dr_mgr_type || "");
        setDrMgrId(d.dr_mgr_id || "");

        setEmployeeType(d.emp_type_id || "");
        setEmployeeStatus(d.emp_stat_id || "");
        setGrossSalary(
          d.sal_amt !== null && d.sal_amt !== undefined ? d.sal_amt : "",
        );

        if (d.user_id_stat === 1) {
          setUseMobile(true);
          setUseEmail(false);
          setUserIdStat(1);
        } else {
          setUseMobile(false);
          setUseEmail(true);
          setUserIdStat(0);
        }

        setSelectedZones(d.zone_id?.split(",") || []);
        setSelectedRegions(d.reg_id?.split(",") || []);
        setSelectedAreas(d.area_id?.split(",") || []);
        setSelectedTerritories(d.ter_id?.split(",") || []);
        setSelectedBeats(d.beat_id?.split(",") || []);

        // Login details
        setUserId(d.user_name || "");
        setPassword("");
        setConfirmPassword("");

        // Access flags
        setWebAccess(d.web_acc_stat === 0 ? "yes" : "no");
        setAppAccess(d.app_acc_stat === 0 ? "yes" : "no");

        if (d.image_upl) {
          const imgUrl = `${process.env.REACT_APP_PROFILE_URL}/${d.image_upl}`;
          const img = new Image();
          img.onload = () => setPreviewImage(imgUrl);
          img.onerror = () => setPreviewImage(profile);
          img.src = imgUrl;
          setOldProfileImage(d.image_upl);
        }

        setAppConfigStatus(d.app_config_stat || 0);
        setLastWebLogin(d.last_web_login || "");
        setLastAppLogin(d.last_app_login || "");
        setAppVersion(d.app_version || "");
        setAuthKey(d.auth_key || "");
        setOtp(d.app_otp || "");

        setAppConfigStatus(d.app_stat || 0);
        setDelFlag(d.del_flag || 0);
        setAccStatus(d.acc_stat || 0);
        setDeactivateType(String(d.deact_type || "0"));
        setDeactivateRemarks(d.deact_rem || "");
        setExistingPass(d.user_pass || null);
        setFlag(d.user_id > 0 ? 1 : 0);

        // These come from `d` (getUserData response) directly — kept outside
        // the zone/region/area/territory/beat API block below so they're
        // always set regardless of whether that block's calls succeed or fail.
        setPlanSubCutoff(String(d.plan_rule_id || "0"));
        setPsDay(d.plan_rule_day || "");
        setPlanApproval(String(d.plan_app_stat || "0"));

        // PHP-backed rule fields (column names as in master_label_mas.table_column_name)
        setPlanResched(String(d.rule_plan_reshed || "0"));
        setCallObjType(String(d.rule_call_obj_type || "0"));
        setCallObj(String(d.rule_call_obj || "0"));
        setPlanCamp(String(d.rule_plan_camp || "0"));
        setPlanVa(String(d.rule_plan_va || "0"));
        setEventInvAmt(String(d.rule_inv_amt || "0"));
        setEventRoiAmt(String(d.rule_roi_amt || "0"));
        setPhotoMedia(String(d.rule_photo_type || "0"));
        setAccountCreation(String(d.rule_add_account || "0"));
        setEventRule(String(d.event_rule || "0"));
        setExpCallCnt(
          d.exp_call_cnt !== null &&
            d.exp_call_cnt !== undefined &&
            Number(d.exp_call_cnt) > 0
            ? String(d.exp_call_cnt)
            : "",
        );
        setTeamRule(String(d.bu_stat || "0"));
        setHcpRate(
          d.hcp_cl_rate !== null && d.hcp_cl_rate !== undefined
            ? String(d.hcp_cl_rate)
            : "",
        );
        setPosRate(
          d.pos_cl_rate !== null && d.pos_cl_rate !== undefined
            ? String(d.pos_cl_rate)
            : "",
        );
        setCoachingTgt(
          d.coaching_tgt !== null && d.coaching_tgt !== undefined
            ? String(d.coaching_tgt)
            : "",
        );
        setCoachSubCutoff(String(d.rule_coaching || "0"));
        setCoachWeekend(d.rule_coaching_weekend || "");
        setCoachRsDay(d.rule_coaching_lag || "");
        setExpSubCutoff(String(d.exp_rule_id ?? "6"));
        setExpWeekend(String(d.exp_rule_day || "1"));
        setExpLagDay(String(d.exp_rule_lag || "1"));
        setExpDate(String(d.exp_rule_dt || "5"));

        setRepSubCutoff(String(d.report_rule_id || "0"));
        setWeekend(d.report_rule_day || ""); // if needed
        setRsDay(d.report_rule_lag || "");

        setReportType(String(d.rep_type || "0"));
        setDataMode(String(d.data_mode || "0"));
        setLocationTracking(String(d.loc_stat || "0"));
        setSelfie(String(d.selfi_stat || "0"));
        setAttendance(String(d.att_stat || "0"));

        setWeeklyOff(d.weekly_off ? d.weekly_off.split(",") : []);

        // Handle relieving date - filter out invalid default dates
        const relievingDateStr = d.emp_reliev_dt
          ? d.emp_reliev_dt.split("T")[0]
          : "";
        const invalidDates = [
          "1900-01-01",
          "1970-01-01",
          "0000-00-00",
          "1899-12-31",
        ];
        setRelievingDate(
          relievingDateStr && !invalidDates.includes(relievingDateStr)
            ? relievingDateStr
            : "",
        );

        const dobStr = d.emp_dob ? d.emp_dob.split("T")[0] : "";
        setDateOfBirth(dobStr && !invalidDates.includes(dobStr) ? dobStr : "");

        /* ---------- build the "original" snapshot straight from `d`
           (not from state, since state updates above are async) so
           the Update button can compare against it later ---------- */
        setOriginalData({
          selectedBU: d.b_unit ? d.b_unit.split(",") : [],
          defaultBU: priBu,
          selectedType: d.user_type || "",
          selectedDept: d.dep_id || "",
          selectedDesig: d.desig_id || "",
          selectedTitle: d.user_sal || "",
          employeeCode: d.emp_code || "",
          fullName: d.first_name || "",
          lastName: d.last_name || "",
          mobileNum: d.mob_no || "",
          email: d.email_id || "",
          address: d.user_addr || "",
          otherRef: d.user_ref || "",
          dateOfBirth: dobStr && !invalidDates.includes(dobStr) ? dobStr : "",
          dateOfJoin:
            d.emp_doj && d.emp_doj !== "1900-01-01T00:00:00.000Z"
              ? d.emp_doj.split("T")[0]
              : "",
          hq: d.hq_name || "",
          selectedReportType: d.rep_to_type || "",
          selectedReportTo: d.repto_id || "",
          drMgrType: d.dr_mgr_type || "",
          drMgrId: d.dr_mgr_id || "",
          employeeType: d.emp_type_id || "",
          employeeStatus: d.emp_stat_id || "",
          grossSalary:
            d.sal_amt !== null && d.sal_amt !== undefined ? d.sal_amt : "",
          userIdStat: d.user_id_stat === 1 ? 1 : 0,
          userId: d.user_name || "",
          webAccess: d.web_acc_stat === 0 ? "yes" : "no",
          appAccess: d.app_acc_stat === 0 ? "yes" : "no",
          selectedZones: d.zone_id?.split(",") || [],
          selectedRegions: d.reg_id?.split(",") || [],
          selectedAreas: d.area_id?.split(",") || [],
          selectedTerritories: d.ter_id?.split(",") || [],
          selectedBeats: d.beat_id?.split(",") || [],
          planSubCutoff: String(d.plan_rule_id || "0"),
          psDay: d.plan_rule_day || "",
          planApproval: String(d.plan_app_stat || "0"),
          planResched: String(d.rule_plan_reshed || "0"),
          callObjType: String(d.rule_call_obj_type || "0"),
          callObj: String(d.rule_call_obj || "0"),
          planCamp: String(d.rule_plan_camp || "0"),
          planVa: String(d.rule_plan_va || "0"),
          eventInvAmt: String(d.rule_inv_amt || "0"),
          eventRoiAmt: String(d.rule_roi_amt || "0"),
          photoMedia: String(d.rule_photo_type || "0"),
          accountCreation: String(d.rule_add_account || "0"),
          eventRule: String(d.event_rule || "0"),
          expCallCnt:
            d.exp_call_cnt !== null &&
            d.exp_call_cnt !== undefined &&
            Number(d.exp_call_cnt) > 0
              ? String(d.exp_call_cnt)
              : "",
          teamRule: String(d.bu_stat || "0"),
          hcpRate:
            d.hcp_cl_rate !== null && d.hcp_cl_rate !== undefined
              ? String(d.hcp_cl_rate)
              : "",
          posRate:
            d.pos_cl_rate !== null && d.pos_cl_rate !== undefined
              ? String(d.pos_cl_rate)
              : "",
          coachingTgt:
            d.coaching_tgt !== null && d.coaching_tgt !== undefined
              ? String(d.coaching_tgt)
              : "",
          coachSubCutoff: String(d.rule_coaching || "0"),
          coachWeekend: d.rule_coaching_weekend || "",
          coachRsDay: d.rule_coaching_lag || "",
          expSubCutoff: String(d.exp_rule_id ?? "6"),
          expWeekend: String(d.exp_rule_day || "1"),
          expLagDay: String(d.exp_rule_lag || "1"),
          expDate: String(d.exp_rule_dt || "5"),
          repSubCutoff: String(d.report_rule_id || "0"),
          weekend: d.report_rule_day || "",
          rsDay: d.report_rule_lag || "",
          reportType: String(d.rep_type || "0"),
          dataMode: String(d.data_mode || "0"),
          locationTracking: String(d.loc_stat || "0"),
          selfie: String(d.selfi_stat || "0"),
          attendance: String(d.att_stat || "0"),
          weeklyOff: d.weekly_off ? d.weekly_off.split(",") : [],
          relievingDate:
            relievingDateStr && !invalidDates.includes(relievingDateStr)
              ? relievingDateStr
              : "",
          deactivateType: String(d.deact_type || "0"),
          deactivateRemarks: d.deact_rem || "",
        });

        if (d.zone_id) {
          try {
            const zoneIds = d.zone_id.split(",");
            setSelectedZones(zoneIds);
            const regRes = await axios.post("/getRegion", { zone: zoneIds });
            const regData = regRes.data.data || [];
            setRegions(regData);

            const regs = d.reg_id?.split(",") || [];
            setSelectedRegions(regs);

            if (regs.length) {
              const areaRes = await axios.post("/getAreaData", { reg: regs });
              const areaData = areaRes.data.data || [];
              setAreas(areaData);

              const areas = d.area_id?.split(",") || [];
              setSelectedAreas(areas);

              if (areas.length) {
                const terRes = await axios.post("/getTerritory", {
                  area: areas,
                });
                const terData = terRes.data.data || [];
                setTerritories(terData);

                const ters = d.ter_id?.split(",") || [];
                setSelectedTerritories(ters);

                if (ters.length) {
                  try {
                    const beatRes = await axios.post("/getBeat", { ter: ters });
                    setBeats(beatRes.data.data || []);
                    setSelectedBeats(d.beat_id?.split(",") || []);
                  } catch (beatErr) {
                    console.error("Failed to load beat data", beatErr);
                  }
                }
              }
            }
          } catch (terErr) {
            console.error("Failed to load territory hierarchy", terErr);
          }
        }
      }
    } catch (e) {
      console.error("Failed to fetch user", e);
    }
  };

  useEffect(() => {
    const init = async () => {
      await getBusinessUnit();
      const types = await getUserTypes();
      await getReportingTypes();
      await getUserDropdown();
      await getZoneMas();
      await getEmpDropdowns();
      await getWeekDays();
      if (id > 0) {
        await getUserDetails(types);
      }
    };
    init();
  }, []);

  useEffect(() => {
    if (selectedReportType) {
      getReportToUsers(selectedReportType);
    }
  }, [selectedReportType]);

  useEffect(() => {
    if (drMgrType) {
      getDrMgrUsers(drMgrType);
    }
  }, [drMgrType]);

  useEffect(() => {
    const token = localStorage.getItem("session-token");
    if (token) {
      try {
        let decoded = jwtDecode(token);
        setSessionId(decoded.user_id);
        setSessionUserType(decoded.user_type);
        setSessionDesigId(decoded.desig_id);
      } catch (err) {
        console.log(err);
      }
    }
  }, []);

  useEffect(() => {
    if (selectedBU.length === 0) {
      setDefaultBU("");
      return;
    }
    setDefaultBU((prev) =>
      selectedBU.map(String).includes(String(prev))
        ? String(prev)
        : String(selectedBU[0]),
    );
  }, [selectedBU]);

  const [confirmationDialog, setConfirmationDialog] = useState({
    open: false,
    title: "",
    message: "",
    onConfirm: null,
    confirmText: "Confirm",
    cancelText: "Cancel",
    confirmColor: "primary",
  });

  const showConfirmationDialog = (config) => {
    setConfirmationDialog((prev) => ({ ...prev, ...config, open: true }));
  };

  const closeConfirmationDialog = () => {
    setConfirmationDialog((prev) => ({ ...prev, open: false }));
  };

  const showLogoutConfirmation = (row) => {
    showConfirmationDialog({
      title: "Confirmation",
      message: `Are you sure you want ${fullName} ${lastName} to LOGOUT from app?`,
      confirmText: "OK",
      cancelText: "Close",
      confirmColor: "primary",
      onConfirm: () => handleAppLogout(),
    });
  };

  const checkPasswordValidation = (value) => {
    const isWhitespace = /\s/;
    if (isWhitespace.test(value)) {
      return "Password must not contain Whitespaces.";
    }

    const isValidLength = /^.{8,}$/;
    if (!isValidLength.test(value)) {
      return "Password must be at least 8 Characters Long.";
    }

    const hasTwoLowercase = /(?:.*[a-z]){2,}/;
    if (!hasTwoLowercase.test(value)) {
      return "Password must have at least 2 Lowercase Characters.";
    }

    const hasTwoUppercase = /(?:.*[A-Z]){2,}/;
    if (!hasTwoUppercase.test(value)) {
      return "Password must have at least 2 Uppercase Characters.";
    }

    const isContainsNumber = /[0-9]/;
    if (!isContainsNumber.test(value)) {
      return "Password must contain at least one Digit.";
    }

    const isContainsSymbol = /[~`!@#$%^&*()--+={}\[\]|\\:;"'<>,.?/_₹]/;
    if (!isContainsSymbol.test(value)) {
      return "Password must contain at least one Special Symbol.";
    }

    return 1;
  };

  const territoryLevel = getLevel(selectedType);
  const reportToTypeOptions = getReportToTypes(selectedType, reportingTypes);

  /* ---------- validation: only fields that are shown AND mandatory in master_label_mas ---------- */
  const validate = () => {
    let temp = {};
    const empty = (v) =>
      v === "" ||
      v === null ||
      v === undefined ||
      (typeof v === "string" && v.trim() === "");

    if (req("User Type") && !selectedType)
      temp.selectedType = `Please select ${userTypeLabel}`;
    if (req("Department") && !selectedDept)
      temp.selectedDept = `Please select ${departmentLabel}`;
    if (req("Designation") && !selectedDesig)
      temp.selectedDesig = `Please select ${desigLabel}`;
    if (req("Title") && !selectedTitle)
      temp.selectedTitle = `Please select ${lbl("Title", "Title")}`;
    if (req("Employee Code") && empty(employeeCode))
      temp.employeeCode = `${lbl("Employee Code", "Employee Code")} is required`;
    if (req("First Name") && empty(fullName))
      temp.fullName = `${lbl("First Name", "First Name")} is required`;
    if (req("User ID") && !String(userId).trim())
      temp.userId = "Please Select Mobile No. OR Email ID for username!";

    if (req("Mobile") && !String(mobileNum).trim())
      temp.mobileNum = `${lbl("Mobile", "Mobile number")} is required`;
    if (
      show("Mobile") &&
      String(mobileNum).trim() !== "" &&
      String(mobileNum).trim().length < 10
    )
      temp.mobileNum = "Please Enter Valid 10 digit mobile number";

    if (req("Email") && !email.trim())
      temp.email = `${lbl("Email", "Email")} is required`;
    if (show("Email") && email.trim() !== "" && !emailRegex.test(email.trim()))
      temp.email = "Please Enter a valid Email";

    if (req("Address") && empty(address))
      temp.address = `${lbl("Address", "Address")} is required`;
    if (req("HQ") && empty(hq)) temp.hq = `Please Enter ${lbl("HQ", "HQ")}`;
    if (req("Date Of Birth") && !dateOfBirth)
      temp.dateOfBirth = `${lbl("Date Of Birth", "Date of Birth")} is required`;
    if (req("Date Of Joining") && !dateOfJoin)
      temp.dateOfJoin = `${lbl("Date Of Joining", "Date of Joining")} is required`;
    if (req("Any Other Reference") && empty(otherRef))
      temp.otherRef = `${lbl("Any Other Reference", "Any Other Reference")} is required`;

    if (req("Reporting To Type") && !selectedReportType)
      temp.reportType = `Please Select ${lbl("Reporting To Type", "Reporting To Type")}`;
    if (req("Reporting To") && !selectedReportTo)
      temp.reportTo = `Please Select ${lbl("Reporting To", "Reporting To")}`;
    if (req("Direct Manager To Type") && !drMgrType)
      temp.drMgrType = `Please Select ${lbl("Direct Manager To Type", "Direct Manager To Type")}`;
    if (req("Direct Manager To") && !drMgrId)
      temp.drMgrId = `Please Select ${lbl("Direct Manager To", "Direct Manager To")}`;
    if (req("Employee Type") && !employeeType)
      temp.employeeType = `Select ${lbl("Employee Type", "Employee Type")}`;
    if (req("Employee Status") && !employeeStatus)
      temp.employeeStatus = `Select ${lbl("Employee Status", "Employee Status")}`;
    if (req("Business Unit") && (!selectedBU || selectedBU.length === 0))
      temp.selectBUnit = `Please select ${businessLabel}`;
    if (req("Business Unit") && !defaultBU)
      temp.defaultBU = `Please select Primary ${businessLabel}`;
    if (req("Expense Total Calls") && empty(expCallCnt))
      temp.expCallCnt = `${lbl("Expense Total Calls", "Expense Total Calls")} is required`;
    if (show("Gross Salary")) {
      if (req("Gross Salary") && empty(String(grossSalary ?? ""))) {
        temp.grossSalary = `${lbl("Gross Salary", "Gross Salary")} is required`;
      } else if (
        grossSalary &&
        (isNaN(Number(grossSalary)) || Number(grossSalary) < 0)
      ) {
        temp.grossSalary = `Enter valid ${lbl("Gross Salary", "Gross Salary")}`;
      }
    }

    // HCP / POS Call Rate: only for user types 8, 9, 10
    if (req("HCP Call Rate") && empty(hcpRate))
      temp.hcpRate = `${lbl("HCP Call Rate", "HCP Call Rate")} is required`;
    if (req("POS Call Rate") && empty(posRate))
      temp.posRate = `${lbl("POS Call Rate", "POS Call Rate")} is required`;

    // Coaching Target: hidden for user types 9 and 11, so not validated there
    if (showCoaching && req("Coaching Target") && empty(coachingTgt))
      temp.coachingTgt = `${lbl("Coaching Target", "Coaching Target")} is required`;

    // Territory validation: field must be applicable to the user type, visible and mandatory
    if (territoryLevel > 0) {
      if (showZone && req("Zone") && selectedZones.length === 0) {
        temp.zone = `Select ${zonelabel}`;
      }
      if (showRegion && req("Region") && selectedRegions.length === 0) {
        temp.region = `Select ${regLabel}`;
      }
      if (showArea && req("Area") && selectedAreas.length === 0) {
        temp.area = `Select ${areaLabel}`;
      }
      if (
        showTerritory &&
        req("Territory") &&
        selectedTerritories.length === 0
      ) {
        temp.territory = `Select ${territoryLabel}`;
      }
      if (showBeat && req("Beat Assigned") && selectedBeats.length === 0) {
        temp.beat = `Select ${lbl("Beat Assigned", "Beat")}`;
      }
    }

    // ADD USER
    if (!id) {
      if (show("Password")) {
        if (!password.trim()) {
          if (req("Password"))
            temp.password = `${lbl("Password", "Password")} is required`;
        } else {
          const pwdCheck = checkPasswordValidation(password);
          if (pwdCheck !== 1) temp.password = pwdCheck;
        }
      }
      if (show("Confirm Password")) {
        if (!confirmPassword.trim()) {
          if (req("Confirm Password"))
            temp.confirmPassword = `${lbl("Confirm Password", "Confirm Password")} is required`;
        } else if (password !== confirmPassword) {
          temp.confirmPassword = "Password & Confirm Password does not match";
        }
      }
    }

    // UPDATE USER
    if (id && (password || confirmPassword)) {
      if (!password || !confirmPassword) {
        temp.confirmPassword = "Both password fields are required";
      } else if (password !== confirmPassword) {
        temp.confirmPassword = "Password & Confirm Password does not Match";
      } else {
        const pwdCheck = checkPasswordValidation(password);
        if (pwdCheck !== 1) {
          temp.password = pwdCheck;
        }
      }
    }
    setErrors(temp);

    const duplicateKeys = ["email", "mobileNum", "employeeCode"];
    const hasDuplicateError = duplicateKeys.some((key) => duplicateErrors[key]);

    return Object.keys(temp).length === 0 && !hasDuplicateError;
  };

  const handleSubmit = async () => {
    if (!validate()) return;
    setModifyLoading(true);
    try {
      const formData = new FormData();

      // Helper to get name by id from an options array
      const getNames = (selectedIds, options, valueKey, labelKey) => {
        if (!selectedIds || selectedIds.length === 0) return "";
        return selectedIds
          .map((id) => {
            const found = options.find(
              (o) => String(o[valueKey]) === String(id),
            );
            return found ? found[labelKey] : "";
          })
          .join(",");
      };

      formData.append("user_id", id || 0);
      formData.append("user_type", selectedType);
      formData.append("dept_id", selectedDept);
      formData.append("design_id", selectedDesig);
      formData.append("title_id", selectedTitle);
      formData.append("emp_code", employeeCode.trim());
      formData.append("first_name", fullName.trim());
      formData.append("last_name", lastName.trim());
      formData.append("mobile", mobileNum);
      formData.append("email_id", email);
      formData.append("dob", dateOfBirth);
      formData.append("doj", dateOfJoin);
      formData.append("address", address);
      formData.append("user_id_stat", userIdStat);
      formData.append("emp_type", employeeType);
      formData.append("emp_stat", employeeStatus);
      formData.append("gross_salary", grossSalary || 0);
      formData.append("other_ref", otherRef);
      formData.append("hq", hq.trim());

      // Business Unit IDs + Names
      formData.append("buUnit", selectedBU.join(","));
      formData.append(
        "buUnitName",
        getNames(selectedBU, businessUnits, "id", "brand_name"),
      );
      formData.append(
        "pri_bu",
        selectedBU.length === 1 ? selectedBU[0] : defaultBU,
      );

      if (territoryLevel > 0) {
        if (mngType === 1) {
          formData.append("zone_id", selectedZones.join(","));
          formData.append(
            "zone_name",
            getNames(selectedZones, zones, "id", "zone_name"),
          );
          formData.append("reg_id", 0);
          formData.append("reg_Name", "");
          formData.append("area_id", 0);
          formData.append("area_name", "");
          formData.append("ter_id", 0);
          formData.append("ter_name", "");
          formData.append("beat_id", 0);
          formData.append("beat_name", "");
        } else if (mngType === 2) {
          formData.append("zone_id", selectedZones.join(","));
          formData.append(
            "zone_name",
            getNames(selectedZones, zones, "id", "zone_name"),
          );
          formData.append("reg_id", selectedRegions.join(","));
          formData.append(
            "reg_Name",
            getNames(selectedRegions, regions, "id", "reg_name"),
          );
          formData.append("area_id", 0);
          formData.append("area_name", "");
          formData.append("ter_id", 0);
          formData.append("ter_name", "");
          formData.append("beat_id", 0);
          formData.append("beat_name", "");
        } else if (mngType === 3) {
          formData.append("zone_id", selectedZones.join(","));
          formData.append(
            "zone_name",
            getNames(selectedZones, zones, "id", "zone_name"),
          );
          formData.append("reg_id", selectedRegions.join(","));
          formData.append(
            "reg_Name",
            getNames(selectedRegions, regions, "id", "reg_name"),
          );
          formData.append("area_id", selectedAreas.join(","));
          formData.append(
            "area_name",
            getNames(selectedAreas, areas, "id", "area_name"),
          );
          formData.append("ter_id", 0);
          formData.append("ter_name", "");
          formData.append("beat_id", 0);
          formData.append("beat_name", "");
        } else if (mngType === 4) {
          formData.append("zone_id", selectedZones.join(","));
          formData.append(
            "zone_name",
            getNames(selectedZones, zones, "id", "zone_name"),
          );
          formData.append("reg_id", selectedRegions.join(","));
          formData.append(
            "reg_Name",
            getNames(selectedRegions, regions, "id", "reg_name"),
          );
          formData.append("area_id", selectedAreas.join(","));
          formData.append(
            "area_name",
            getNames(selectedAreas, areas, "id", "area_name"),
          );
          formData.append("ter_id", selectedTerritories.join(","));
          formData.append(
            "ter_name",
            getNames(selectedTerritories, territories, "id", "ter_name"),
          );
          formData.append("beat_id", 0);
          formData.append("beat_name", "");
        } else if (mngType === 0) {
          formData.append("zone_id", selectedZones.join(","));
          formData.append(
            "zone_name",
            getNames(selectedZones, zones, "id", "zone_name"),
          );
          formData.append("reg_id", selectedRegions.join(","));
          formData.append(
            "reg_Name",
            getNames(selectedRegions, regions, "id", "reg_name"),
          );
          formData.append("area_id", selectedAreas.join(","));
          formData.append(
            "area_name",
            getNames(selectedAreas, areas, "id", "area_name"),
          );
          formData.append("ter_id", selectedTerritories.join(","));
          formData.append(
            "ter_name",
            getNames(selectedTerritories, territories, "id", "ter_name"),
          );
          formData.append("beat_id", selectedBeats.join(","));
          formData.append(
            "beat_name",
            getNames(selectedBeats, beats, "id", "beat_name"),
          );
        }
      } else {
        formData.append("zone_id", 0);
        formData.append("zone_name", "");
        formData.append("reg_id", 0);
        formData.append("reg_Name", "");
        formData.append("area_id", 0);
        formData.append("area_name", "");
        formData.append("ter_id", 0);
        formData.append("ter_name", "");
        formData.append("beat_id", 0);
        formData.append("beat_name", "");
      }

      formData.append("report_type", selectedReportType);
      formData.append("report_user_id", selectedReportTo);
      // Direct Manager (Excel columns: dr_mgr_type, dr_mgr_id)
      formData.append("dr_mgr_type", drMgrType || 0);
      formData.append("dr_mgr_id", drMgrId || 0);
      formData.append("user_name", userId);
      formData.append("password", password || existingPass);
      formData.append("conf_password", confirmPassword);
      formData.append("web_access", webAccess === "yes" ? 0 : 1);
      formData.append("app_access", appAccess === "yes" ? 0 : 1);
      formData.append("plan_sub_cutoff", planSubCutoff);
      formData.append("ps_day", showPlanDay ? (psDay ? psDay : 0) : 0);
      formData.append("plan_approval", planApproval);

      // PHP-backed fields — keys are the Excel table_column_name values.
      // Submission Rules fields apply only to user type >= 6, so send 0 otherwise.
      formData.append("rule_plan_reshed", planResched || 0);
      formData.append("rule_call_obj_type", callObjType || 0);
      formData.append("rule_call_obj", callObj || 0);
      formData.append("rule_plan_camp", planCamp || 0);
      formData.append("rule_plan_va", planVa || 0);
      formData.append("rule_inv_amt", eventInvAmt || 0);
      formData.append("rule_roi_amt", eventRoiAmt || 0);
      formData.append("rule_photo_type", photoMedia || 0);
      formData.append("rule_add_account", accountCreation || 0);
      formData.append("event_rule", eventRule || 0);
      formData.append("exp_call_cnt", expCallCnt || 0);
      formData.append("bu_stat", teamRule || 0);
      // Coaching Submission rules (user type >= 6, not for 9 / 11)
      formData.append("rule_coaching", showCoaching ? coachSubCutoff : 0);
      formData.append(
        "rule_coaching_weekend",
        showCoaching && showCoachWeekend ? coachWeekend : "",
      );
      formData.append(
        "rule_coaching_lag",
        showCoaching && showCoachRsDay ? (coachRsDay ? coachRsDay : 0) : 0,
      );
      // Expense rules (Excel columns exp_rule_id / exp_rule_day / exp_rule_lag / exp_rule_dt)
      formData.append("exp_rule_id", expSubCutoff);
      formData.append("exp_rule_day", showExpWeekend ? expWeekend || 1 : 0);
      formData.append("exp_rule_lag", showExpLag ? expLagDay || 1 : 0);
      formData.append("exp_rule_dt", showExpDate ? expDate || 5 : 0);
      // HCP / POS rates apply only to user types 8, 9, 10
      formData.append("hcp_cl_rate", hcpRate || 0);
      formData.append("pos_cl_rate", posRate || 0);
      formData.append("coaching_tgt", showCoaching ? coachingTgt || 0 : 0);

      formData.append("rep_sub_cutoff", repSubCutoff);
      formData.append("weekend", showWeekend ? weekend : "");
      formData.append("rs_day", showRsDay ? (rsDay ? rsDay : 0) : 0);
      formData.append("data_mode", dataMode);
      formData.append("location_tracking", locationTracking);
      formData.append("selfie", selfie);
      formData.append("attendance", attendance);

      formData.append("weekly_off", weeklyOff.join(","));
      formData.append("dor", relievingDate);
      formData.append("deact_type", deactivateType);
      formData.append("deactRemarks", deactivateRemarks);
      formData.append("flag", flag);
      formData.append("rep_type", reportType);
      formData.append(
        "desig_name",
        getNames([selectedDesig], designations, "id", "desig_name"),
      );
      formData.append("oldStat", accStatus);

      if (selectedFile) {
        formData.append("profileImg_file", selectedFile);
      } else {
        formData.append("hdprofileImg", oldProfileImage);
      }

      const res = await axios.post("/AddNewUser", formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      if (res.data.status === 200) {
        setToast({
          open: true,
          message: res.data.message,
          severity: "success",
        });

        setTimeout(() => {
          navigate(-1);
        }, 2000);
      }
      if (res.data.status === 400) {
        setToast({
          open: true,
          message: res.data.message,
          severity: "error",
        });
      }
    } catch (err) {
      setToast({
        open: true,
        message: "something went wrong try again!!",
        severity: "error",
      });
      console.error(err);
    } finally {
      setTimeout(() => {
        setModifyLoading(false);
      }, 2500);
      setOpenSaveDialog(false);
    }
  };

  // Only fields that are visible in master_label_mas are validated.
  const validateDeactivation = () => {
    let temp = {};

    if (req("Date Of Relieving") && !relievingDate)
      temp.relievingDate = `${lbl("Date Of Relieving", "Date of Relieving")} is required`;
    if (req("Deactivation Type") && (!deactivateType || deactivateType === "0"))
      temp.deactivateType = `Please select ${lbl("Deactivation Type", "deactivation type")}`;
    if (req("Remarks") && !deactivateRemarks.trim())
      temp.deactivateRemarks = `${lbl("Remarks", "Remarks")} are required`;

    setErrors((prev) => ({ ...prev, ...temp }));

    return Object.keys(temp).length === 0;
  };

  const handleDeactivateClick = () => {
    if (!validateDeactivation()) return;
    setOpenDeactivateDialog(true);
  };

  const handleConfirmDeactivate = async () => {
    const payload = {
      user_id: id,
      dor: relievingDate,
      deact_type: deactivateType,
      deactRemarks: deactivateRemarks,
    };

    try {
      const res = await axios.post("/userDeactivate", payload);

      if (res.data.status === 200) {
        setToast({
          open: true,
          message: res.data.message,
          severity: "success",
        });
        setOpenDeactivateDialog(false);
        navigate(-1);
      } else {
        setToast({
          open: true,
          message: res.data.message || "Failed to deactivate user",
          severity: "error",
        });
      }
    } catch (err) {
      setToast({
        open: true,
        message: "Server error while deactivating user",
        severity: "error",
      });
    }
  };

  const handleFileChange = (e) => {
    const file = e.target.files[0];
    if (!file) return;

    // 1. File size check (2MB)
    if (file.size > 2 * 1024 * 1024) {
      setToast({
        open: true,
        message: "File size must be under 2MB",
        severity: "error",
      });
      e.target.value = "";
      return;
    }

    // 2. Extension check
    const allowed = /jpeg|jpg|gif|jpe|png/;
    const ext = file.name.split(".").pop().toLowerCase();
    if (!allowed.test(ext)) {
      setToast({
        open: true,
        message: "Only jpg, jpeg, png, gif files are allowed",
        severity: "error",
      });
      e.target.value = "";
      return;
    }

    // 3. MIME type check
    if (!allowed.test(file.type)) {
      setToast({
        open: true,
        message: "Only jpg, jpeg, png, gif file types are allowed",
        severity: "error",
      });
      e.target.value = "";
      return;
    }

    // 4. Safe filename check (no double extensions like file.php.jpg)
    const nameParts = file.name.split(".");
    const allowedTypes = ["jpg", "jpeg", "png", "gif", "jpe"];
    const middleParts = nameParts.slice(1, -1);
    const hasDangerousExt = middleParts.some(
      (part) => !allowedTypes.includes(part.toLowerCase()),
    );
    if (hasDangerousExt) {
      setToast({
        open: true,
        message: "Invalid filename",
        severity: "error",
      });
      e.target.value = "";
      return;
    }

    setSelectedFile(file);
    setFileName(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      setPreviewImage(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleMobileCheck = () => {
    setUseMobile(true);
    setUseEmail(false);
    setUserIdStat(1);
    setUserId(mobileNum);
  };

  const handleEmailCheck = () => {
    setUseEmail(true);
    setUseMobile(false);
    setUserIdStat(0);
    setUserId(email);
  };

  const handleFirstNameChange = (value) => {
    const regex = /^[a-zA-Z_][a-zA-Z_\s]*$|^$/;

    if (!regex.test(value)) {
      setToast({
        open: true,
        message: "Special Characters Not Allowed",
        severity: "warning",
      });
      return;
    }

    setFullName(value);
  };

  const handleLastNameChange = (value) => {
    const regex = /^[a-zA-Z_][a-zA-Z_\s]*$|^$/;

    if (!regex.test(value)) {
      setToast({
        open: true,
        message: "Special Characters Not Allowed",
        severity: "warning",
      });
      return;
    }

    setLastName(value);
  };

  const handleZoneChange = async (value) => {
    const val = Array.isArray(value) ? value : [value];

    setSelectedZones(val);
    setSelectedRegions([]);
    setSelectedAreas([]);
    setSelectedTerritories([]);
    setSelectedBeats([]);
    if (val.length > 0) {
      try {
        const res = await axios.post("/getRegion", {
          zone: val,
        });

        setRegions(res.data.data || []);
      } catch (err) {
        console.error(
          "Get Region API error:",
          err.response?.data || err.message,
        );
        setRegions([]);
      }
    } else {
      setRegions([]);
      setAreas([]);
      setTerritories([]);
      setBeats([]);
    }
  };

  const handleRegionChange = async (value) => {
    const val = Array.isArray(value) ? value : [value];
    setSelectedRegions(val);
    setSelectedAreas([]);
    setSelectedTerritories([]);
    setSelectedBeats([]);
    if (val.length > 0) {
      try {
        const res = await axios.post("/getAreaData", {
          reg: val,
        });

        setAreas(res.data.data || []);
      } catch (err) {
        console.error("Get Area API error:", err.response?.data || err.message);
        setAreas([]);
      }
    } else {
      setAreas([]);
      setTerritories([]);
      setBeats([]);
    }
  };

  const checkEmailDuplicate = async (emailVal) => {
    const trimmed = emailVal.trim();

    // If empty or invalid format, let validate() handle it — don't clear/set here
    if (!trimmed) return;
    if (!emailRegex.test(trimmed)) return;

    try {
      const res = await axios.post("/checkEmailUser", {
        email: trimmed,
        id: id || null,
      });
      if (res.data.status === 400) {
        setDuplicateErrors((prev) => ({ ...prev, email: res.data.message }));
      } else {
        setDuplicateErrors((prev) => {
          const e = { ...prev };
          delete e.email;
          return e;
        });
      }
    } catch (err) {
      console.error("Email check failed", err);
    }
  };

  const checkMobileDuplicate = async (mobileVal) => {
    if (!mobileVal || mobileVal.length < 10) return;
    try {
      const res = await axios.post("/checkMobileNumber", {
        mobile: mobileVal,
        id: id || null,
      });
      if (res.data.status === 400) {
        setDuplicateErrors((prev) => ({
          ...prev,
          mobileNum: res.data.message,
        }));
      } else {
        setDuplicateErrors((prev) => {
          const e = { ...prev };
          delete e.mobileNum;
          return e;
        });
      }
    } catch (err) {
      console.error("Mobile check failed", err);
    }
  };

  const checkEmpCodeDuplicate = async (codeVal) => {
    if (!codeVal.trim()) return;
    try {
      const res = await axios.post("/checkEmpCode", {
        empCode: codeVal,
        id: id || null,
      });
      if (res.data.status === 400) {
        setDuplicateErrors((prev) => ({
          ...prev,
          employeeCode: res.data.message,
        }));
      } else {
        setDuplicateErrors((prev) => {
          const e = { ...prev };
          delete e.employeeCode;
          return e;
        });
      }
    } catch (err) {
      console.error("Emp code check failed", err);
    }
  };

  const handleAreaChange = async (value) => {
    const val = Array.isArray(value) ? value : [value];
    setSelectedAreas(val);
    setSelectedTerritories([]);
    setSelectedBeats([]);
    if (val.length > 0) {
      try {
        const res = await axios.post("/getTerritory", {
          area: val,
        });

        setTerritories(res.data.data || []);
      } catch (err) {
        console.error(
          "Get Territory API error:",
          err.response?.data || err.message,
        );
        setTerritories([]);
      }
    } else {
      setTerritories([]);
      setBeats([]);
    }
  };

  const handleTerritoryChange = async (value) => {
    const val = Array.isArray(value) ? value : [value];

    setSelectedTerritories(val);
    setSelectedBeats([]);
    if (val.length > 0) {
      try {
        const res = await axios.post("/getBeat", {
          ter: val,
        });

        setBeats(res.data.data || []);
      } catch (err) {
        console.error("Get Beat API error:", err.response?.data || err.message);
        setBeats([]);
      }
    } else {
      setBeats([]);
    }
  };

  const handleAppLogout = async () => {
    try {
      const res = await axios.post("/logoutApp", { user_id: id });
      if (res.data.success) {
        setToast({
          open: true,
          message: `${fullName} ${lastName} has been Logged Out!`,
          severity: "success",
        });
        // Refresh user details to reflect updated app_stat
        getUserDetails();
      } else {
        setToast({
          open: true,
          message: res.data.message || "Logout failed",
          severity: "error",
        });
      }
    } catch (err) {
      console.error("Logout error:", err);
      setToast({
        open: true,
        message: "Server error during logout",
        severity: "error",
      });
    } finally {
      closeConfirmationDialog();
    }
  };

  const handleUserTypeChange = (e, typesList = userTypes) => {
    const selected = e.target.value;
    const level = getLevel(selected);
    setSelectedType(selected);
    setMngType(level === 5 ? 0 : level);

    // RESET ALL VISIBILITY
    setShowZone(false);
    setShowRegion(false);
    setShowArea(false);
    setShowTerritory(false);
    setShowBeat(false);

    // CLEAR ERRORS for all territory + report fields when user type changes
    setErrors((prev) => {
      const updated = { ...prev };
      delete updated.selectedType;
      delete updated.zone;
      delete updated.region;
      delete updated.area;
      delete updated.territory;
      delete updated.beat;
      delete updated.reportType;
      delete updated.reportTo;
      delete updated.drMgrType;
      delete updated.drMgrId;
      delete updated.hcpRate;
      delete updated.posRate;
      delete updated.coachingTgt;
      return updated;
    });

    // RESET SELECTED VALUES too (so stale data doesn't linger)
    setSelectedZones([]);
    setSelectedRegions([]);
    setSelectedAreas([]);
    setSelectedTerritories([]);
    setSelectedBeats([]);

    // RESET Report To Type / Report To (their options depend on the user type)
    setSelectedReportType("");
    setSelectedReportTo("");
    setReportToUsers([]);

    // RESET Direct Manager To Type / Direct Manager To (same options rule)
    setDrMgrType("");
    setDrMgrId("");
    setDrMgrUsers([]);

    setShowZone(level >= 1);
    setShowRegion(level >= 2);
    setShowArea(level >= 3);
    setShowTerritory(level >= 4);
    setShowBeat(level >= 5);
  };

  const formatDate = (val) => {
    if (!val) return "";

    let d;
    if (!isNaN(val)) {
      // number (timestamp in seconds)
      d = dayjs(val * 1000);
    } else {
      // ISO string
      d = dayjs(val);
    }

    if (d.year() === 1900) return "";

    return d.format("DD-MMM-YYYY HH:mm:ss");
  };

  /* ---------- helpers for the "disable Update if nothing changed" check ---------- */
  const arraysEqualUnordered = (a = [], b = []) => {
    const normalize = (arr) =>
      (arr || [])
        .map((v) => String(v).trim())
        .filter((v) => v !== "" && v !== "null" && v !== "undefined")
        .sort();
    const normA = normalize(a);
    const normB = normalize(b);
    if (normA.length !== normB.length) return false;
    return normA.every((val, idx) => val === normB[idx]);
  };

  const isUpdateDisabled = () => {
    // Still loading the original snapshot (or it's an ADD flow) — don't block via this check
    if (!originalData) return false;
    // Any of these always count as a change
    if (selectedFile) return false;
    if (password || confirmPassword) return false;

    const unchanged =
      arraysEqualUnordered(selectedBU, originalData?.selectedBU) &&
      String(defaultBU) === String(originalData?.defaultBU) &&
      String(selectedType) === String(originalData?.selectedType) &&
      String(selectedDept) === String(originalData?.selectedDept) &&
      String(selectedDesig) === String(originalData?.selectedDesig) &&
      String(selectedTitle) === String(originalData?.selectedTitle) &&
      String(employeeCode).trim() === String(originalData?.employeeCode) &&
      fullName.trim() === originalData?.fullName &&
      lastName.trim() === originalData?.lastName &&
      Number(mobileNum) === Number(originalData?.mobileNum) &&
      email.trim() === originalData?.email &&
      address.trim() === originalData?.address &&
      otherRef.trim() === originalData?.otherRef &&
      dateOfBirth === originalData?.dateOfBirth &&
      dateOfJoin === originalData?.dateOfJoin &&
      hq.trim() === originalData?.hq &&
      String(selectedReportType) === String(originalData.selectedReportType) &&
      String(selectedReportTo) === String(originalData.selectedReportTo) &&
      String(drMgrType) === String(originalData.drMgrType) &&
      String(drMgrId) === String(originalData.drMgrId) &&
      String(employeeType) === String(originalData.employeeType) &&
      String(employeeStatus) === String(originalData.employeeStatus) &&
      String(grossSalary ?? "") === String(originalData.grossSalary ?? "") &&
      Number(userIdStat) === Number(originalData.userIdStat) &&
      userId === originalData.userId &&
      webAccess === originalData.webAccess &&
      appAccess === originalData.appAccess &&
      arraysEqualUnordered(selectedZones, originalData.selectedZones) &&
      arraysEqualUnordered(selectedRegions, originalData.selectedRegions) &&
      arraysEqualUnordered(selectedAreas, originalData.selectedAreas) &&
      arraysEqualUnordered(
        selectedTerritories,
        originalData.selectedTerritories,
      ) &&
      arraysEqualUnordered(selectedBeats, originalData.selectedBeats) &&
      String(planSubCutoff) === String(originalData.planSubCutoff) &&
      String(psDay || "") === String(originalData.psDay || "") &&
      String(planApproval) === String(originalData.planApproval) &&
      String(planResched) === String(originalData.planResched) &&
      String(callObjType) === String(originalData.callObjType) &&
      String(callObj) === String(originalData.callObj) &&
      String(planCamp) === String(originalData.planCamp) &&
      String(planVa) === String(originalData.planVa) &&
      String(eventInvAmt) === String(originalData.eventInvAmt) &&
      String(eventRoiAmt) === String(originalData.eventRoiAmt) &&
      String(photoMedia) === String(originalData.photoMedia) &&
      String(accountCreation) === String(originalData.accountCreation) &&
      String(eventRule) === String(originalData.eventRule) &&
      String(expCallCnt) === String(originalData.expCallCnt) &&
      String(teamRule) === String(originalData.teamRule) &&
      String(hcpRate) === String(originalData.hcpRate) &&
      String(posRate) === String(originalData.posRate) &&
      String(coachingTgt) === String(originalData.coachingTgt) &&
      String(coachSubCutoff) === String(originalData.coachSubCutoff) &&
      String(coachWeekend || "") === String(originalData.coachWeekend || "") &&
      String(coachRsDay || "") === String(originalData.coachRsDay || "") &&
      String(expSubCutoff) === String(originalData.expSubCutoff) &&
      String(expWeekend || "") === String(originalData.expWeekend || "") &&
      String(expLagDay || "") === String(originalData.expLagDay || "") &&
      String(expDate || "") === String(originalData.expDate || "") &&
      String(repSubCutoff) === String(originalData.repSubCutoff) &&
      String(weekend || "") === String(originalData.weekend || "") &&
      String(rsDay || "") === String(originalData.rsDay || "") &&
      String(reportType) === String(originalData.reportType) &&
      String(dataMode) === String(originalData.dataMode) &&
      String(locationTracking) === String(originalData.locationTracking) &&
      String(selfie) === String(originalData.selfie) &&
      String(attendance) === String(originalData.attendance) &&
      arraysEqualUnordered(weeklyOff, originalData.weeklyOff);

    return unchanged;
  };

  const errText = { color: "#d32f2f", fontSize: "9px", ml: 1 };

  // Free-text fields: letters, digits, space and only _ - /
  const SAFE_TEXT_REGEX = /^[a-zA-Z0-9\s_\-/]*$/;

  const safeTextChange =
    (setter, { trimStart = true } = {}) =>
    (e) => {
      let val = e.target.value;
      if (trimStart) val = val.replace(/^\s+/, "");
      if (!SAFE_TEXT_REGEX.test(val)) return; // ignore disallowed characters
      setter(val);
    };

  // numeric-only (optional single decimal) input handler for rate / target fields
  const numericChange = (setter) => (e) => {
    const val = e.target.value;
    if (/^\d*\.?\d*$/.test(val)) setter(val);
  };

  return (
    <Layout>
      <Grid container spacing={2} sx={{ padding: "8px" }}>
        <Grid size={{ xs: 12, md: 6 }}>
          <Box className="bodyDiv">
            <Typography className="headerName">Primary Details</Typography>

            <Grid container spacing={2}>
              {/* Business Unit */}
              {show("Business Unit") && (
                <Grid size={{ xs: 12, sm: 6 }}>
                  <CommonAppSelect
                    label={businessLabel}
                    value={selectedBU}
                    onChange={(e) => setSelectedBU(e.target.value)}
                    options={businessUnits}
                    multiple
                    valueKey="id"
                    labelKey="brand_name"
                    required={req("Business Unit")}
                    error={Boolean(errors.selectBUnit)}
                  />
                  {errors.selectBUnit && (
                    <Typography sx={errText}>{errors.selectBUnit}</Typography>
                  )}
                </Grid>
              )}

              {/* Primary Business Unit */}
              {show("Business Unit") && (
                <Grid size={{ xs: 12, sm: 6 }}>
                  <CommonAppSelect
                    label={`Primary ${businessLabel}`}
                    value={defaultBU}
                    onChange={(e) => setDefaultBU(String(e.target.value))}
                    options={businessUnits.filter((b) =>
                      selectedBU.map(String).includes(String(b.id)),
                    )}
                    valueKey="id"
                    labelKey="brand_name"
                    required={req("Business Unit")}
                    error={Boolean(errors.defaultBU)}
                  />
                  {errors.defaultBU && (
                    <Typography sx={errText}>{errors.defaultBU}</Typography>
                  )}
                </Grid>
              )}

              {/* User Type */}
              {show("User Type") && (
                <Grid size={{ xs: 12, sm: 6 }}>
                  <CommonAppSelect
                    label={userTypeLabel}
                    value={selectedType}
                    onChange={handleUserTypeChange}
                    options={userTypes}
                    valueKey="id"
                    labelKey="client_alias"
                    error={Boolean(errors.selectedType)}
                    required={req("User Type")}
                  />
                  {errors.selectedType && (
                    <Typography sx={errText}>{errors.selectedType}</Typography>
                  )}
                </Grid>
              )}

              {/* Department */}
              {show("Department") && (
                <Grid size={{ xs: 12, sm: 6 }}>
                  <CommonAppSelect
                    label={departmentLabel}
                    value={selectedDept}
                    onChange={(e) => setSelectedDept(e.target.value)}
                    options={departments}
                    valueKey="id"
                    labelKey="dept_name"
                    error={Boolean(errors.selectedDept)}
                    required={req("Department")}
                  />
                  {errors.selectedDept && (
                    <Typography sx={errText}>{errors.selectedDept}</Typography>
                  )}
                </Grid>
              )}

              {/* Designation */}
              {show("Designation") && (
                <Grid size={{ xs: 12, sm: 6 }}>
                  <CommonAppSelect
                    label={desigLabel}
                    value={selectedDesig}
                    onChange={(e) => setSelectedDesig(e.target.value)}
                    options={designations}
                    valueKey="id"
                    labelKey="desig_name"
                    error={Boolean(errors.selectedDesig)}
                    required={req("Designation")}
                  />
                  {errors.selectedDesig && (
                    <Typography sx={errText}>{errors.selectedDesig}</Typography>
                  )}
                </Grid>
              )}

              {/* Title */}
              {show("Title") && (
                <Grid size={{ xs: 12, sm: 6 }}>
                  <CommonAppSelect
                    label={lbl("Title", "Title")}
                    value={selectedTitle}
                    onChange={(e) => setSelectedTitle(e.target.value)}
                    options={titles}
                    valueKey="id"
                    labelKey="title_name"
                    error={Boolean(errors.selectedTitle)}
                    required={req("Title")}
                  />
                  {errors.selectedTitle && (
                    <Typography sx={errText}>{errors.selectedTitle}</Typography>
                  )}
                </Grid>
              )}

              {/* Employee Code */}
              {show("Employee Code") && (
                <Grid size={{ xs: 12, sm: 6 }}>
                  <TextField
                    label={lbl("Employee Code", "Employee Code")}
                    fullWidth
                    size="small"
                    value={employeeCode}
                    required={req("Employee Code")}
                    onBlur={(e) => checkEmpCodeDuplicate(e.target.value)}
                    onChange={safeTextChange(setEmployeeCode)}
                    error={Boolean(
                      errors.employeeCode || duplicateErrors.employeeCode,
                    )}
                    helperText={
                      errors.employeeCode || duplicateErrors.employeeCode
                    }
                  />
                </Grid>
              )}

              {/* First Name */}
              {show("First Name") && (
                <Grid size={{ xs: 12, sm: 6 }}>
                  <TextField
                    label={lbl("First Name", "First Name")}
                    fullWidth
                    size="small"
                    value={fullName}
                    onChange={(e) => {
                      const onlyText = e.target.value.replace(/^\s+/, "");
                      handleFirstNameChange(onlyText);
                    }}
                    error={Boolean(errors.fullName)}
                    helperText={errors.fullName}
                    required={req("First Name")}
                  />
                </Grid>
              )}

              {/* Last Name */}
              {show("Last Name") && (
                <Grid size={{ xs: 12, sm: 6 }}>
                  <TextField
                    label={lbl("Last Name", "Last Name")}
                    fullWidth
                    size="small"
                    value={lastName}
                    required={req("Last Name")}
                    onChange={(e) => {
                      const onlyText = e.target.value.replace(/^\s+/, "");
                      handleLastNameChange(onlyText);
                    }}
                  />
                </Grid>
              )}

              {/* Mobile */}
              {show("Mobile") && (
                <Grid size={{ xs: 12, sm: 6 }}>
                  <Box display="flex" alignItems="center" gap={1}>
                    <Checkbox
                      checked={useMobile}
                      onChange={handleMobileCheck}
                    />
                    <TextField
                      size="small"
                      label={lbl("Mobile", "Mobile")}
                      value={mobileNum}
                      onChange={(e) => {
                        const value = e.target.value.replace(/\D/g, "");
                        setMobileNum(value);
                        if (useMobile) setUserId(value);
                      }}
                      onBlur={(e) => checkMobileDuplicate(e.target.value)}
                      inputProps={{
                        inputMode: "numeric",
                        pattern: "[0-9]*",
                        maxLength: 10,
                      }}
                      fullWidth
                      error={Boolean(
                        errors.mobileNum || duplicateErrors.mobileNum,
                      )}
                      helperText={errors.mobileNum || duplicateErrors.mobileNum}
                      required={req("Mobile")}
                    />
                  </Box>
                </Grid>
              )}

              {/* Email */}
              {show("Email") && (
                <Grid size={{ xs: 12, sm: 6 }}>
                  <Box display="flex" alignItems="center" gap={1}>
                    <Checkbox checked={useEmail} onChange={handleEmailCheck} />
                    <TextField
                      size="small"
                      label={lbl("Email", "Email")}
                      value={email}
                      onBlur={(e) => checkEmailDuplicate(e.target.value)}
                      onChange={(e) => {
                        const onlyText = e.target.value.replace(/^\s+/, "");
                        setEmail(onlyText);
                        if (useEmail) setUserId(onlyText);
                      }}
                      fullWidth
                      error={Boolean(errors.email || duplicateErrors.email)}
                      helperText={errors.email || duplicateErrors.email}
                      required={req("Email")}
                    />
                  </Box>
                </Grid>
              )}

              {/* Date of Birth */}
              {show("Date Of Birth") && (
                <Grid size={{ xs: 12, sm: 6 }}>
                  <LocalizationProvider dateAdapter={AdapterDayjs}>
                    <DatePicker
                      label={lbl("Date Of Birth", "Date of Birth")}
                      format="DD MMM YYYY"
                      maxDate={dayjs()}
                      value={dateOfBirth ? dayjs(dateOfBirth) : null}
                      onChange={(newValue) => {
                        setDateOfBirth(
                          newValue ? newValue.format("YYYY-MM-DD") : "",
                        );
                      }}
                      slotProps={{
                        textField: {
                          fullWidth: true,
                          size: "small",
                          required: req("Date Of Birth"),
                          error: Boolean(errors.dateOfBirth),
                          helperText: errors.dateOfBirth,
                        },
                      }}
                    />
                  </LocalizationProvider>
                </Grid>
              )}

              {/* Any Other Reference */}
              {show("Any Other Reference") && (
                <Grid size={{ xs: 12, sm: 6 }}>
                  <TextField
                    size="small"
                    label={lbl("Any Other Reference", "Any Other Reference")}
                    fullWidth
                    value={otherRef}
                    required={req("Any Other Reference")}
                    error={Boolean(errors.otherRef)}
                    helperText={errors.otherRef}
                    onChange={safeTextChange(setOtherRef)}
                  />
                </Grid>
              )}

              {/* Date of Joining */}
              {show("Date Of Joining") && (
                <Grid size={{ xs: 12, sm: 6 }}>
                  <LocalizationProvider dateAdapter={AdapterDayjs}>
                    <DatePicker
                      label={lbl("Date Of Joining", "Date of Joining")}
                      format="DD MMM YYYY"
                      maxDate={dayjs()}
                      value={dateOfJoin ? dayjs(dateOfJoin) : null}
                      onChange={(newValue) => {
                        setDateOfJoin(
                          newValue ? newValue.format("YYYY-MM-DD") : "",
                        );
                      }}
                      slotProps={{
                        textField: {
                          fullWidth: true,
                          size: "small",
                          required: req("Date Of Joining"),
                          error: Boolean(errors.dateOfJoin),
                          helperText: errors.dateOfJoin,
                        },
                      }}
                    />
                  </LocalizationProvider>
                </Grid>
              )}

              {/* Employee Type */}
              {show("Employee Type") && (
                <Grid size={{ xs: 12, sm: 6 }}>
                  <CommonAppSelect
                    label={lbl("Employee Type", "Employee Type")}
                    value={employeeType}
                    onChange={(e) => setEmployeeType(e.target.value)}
                    options={empTypes}
                    valueKey="id"
                    labelKey="type"
                    error={Boolean(errors.employeeType)}
                    required={req("Employee Type")}
                  />
                  {errors.employeeType && (
                    <Typography sx={errText}>{errors.employeeType}</Typography>
                  )}
                </Grid>
              )}

              {/* Employee Status */}
              {show("Employee Status") && (
                <Grid size={{ xs: 12, sm: 6 }}>
                  <CommonAppSelect
                    label={lbl("Employee Status", "Employee Status")}
                    value={employeeStatus}
                    onChange={(e) => setEmployeeStatus(e.target.value)}
                    options={empStatusList}
                    valueKey="id"
                    labelKey="emp_stat"
                    error={Boolean(errors.employeeStatus)}
                    required={req("Employee Status")}
                  />
                  {errors.employeeStatus && (
                    <Typography sx={errText}>
                      {errors.employeeStatus}
                    </Typography>
                  )}
                </Grid>
              )}

              {/* Gross Salary */}
              {show("Gross Salary") && (
                <Grid size={{ xs: 12, sm: 6 }}>
                  <TextField
                    label={lbl("Gross Salary", "Gross Salary")}
                    fullWidth
                    size="small"
                    value={grossSalary}
                    required={req("Gross Salary")}
                    onChange={(e) => {
                      // allow only numbers + optional decimal
                      const val = e.target.value;
                      if (/^\d*\.?\d*$/.test(val)) {
                        setGrossSalary(val);
                      }
                    }}
                    error={Boolean(errors.grossSalary)}
                    helperText={errors.grossSalary}
                    inputProps={{ inputMode: "decimal" }}
                  />
                </Grid>
              )}

              {/* Address */}
              {show("Address") && (
                <Grid size={{ xs: 12, sm: 12 }}>
                  <TextField
                    label={lbl("Address", "Address")}
                    fullWidth
                    size="small"
                    multiline
                    minRows={3}
                    value={address}
                    required={req("Address")}
                    onChange={safeTextChange(setAddress)}
                    error={Boolean(errors.address)}
                    helperText={errors.address}
                  />
                </Grid>
              )}
            </Grid>
          </Box>

          <Box className="bodyDiv" style={{ marginTop: "10px" }}>
            <Typography className="headerName">
              {territoryLabel} Details
            </Typography>

            <Grid container spacing={2}>
              {/* HQ */}
              {show("HQ") && (
                <Grid size={{ xs: 12, sm: 6 }}>
                  <TextField
                    label={lbl("HQ", "HQ")}
                    fullWidth
                    size="small"
                    value={hq}
                    onChange={safeTextChange(setHQ)}
                    error={Boolean(errors.hq)}
                    helperText={errors.hq}
                    required={req("HQ")}
                  />
                </Grid>
              )}

              {/* Zone */}
              {showZone && show("Zone") && (
                <Grid size={{ xs: 12, sm: 6 }}>
                  <CommonAppSelect
                    label={zonelabel}
                    value={selectedZones}
                    onChange={(e) => handleZoneChange(e.target.value)}
                    options={zones}
                    multiple
                    valueKey="id"
                    labelKey="zone_name"
                    error={Boolean(errors.zone)}
                    required={req("Zone")}
                  />
                  {errors.zone && (
                    <Typography sx={errText}>{errors.zone}</Typography>
                  )}
                </Grid>
              )}

              {/* Region */}
              {showRegion && show("Region") && (
                <Grid size={{ xs: 12, sm: 6 }}>
                  <CommonAppSelect
                    label={regLabel}
                    value={selectedRegions}
                    options={regions}
                    onChange={(e) => handleRegionChange(e.target.value)}
                    multiple
                    valueKey="id"
                    labelKey="reg_name"
                    error={Boolean(errors.region)}
                    required={req("Region")}
                  />
                  {errors.region && (
                    <Typography sx={errText}>{errors.region}</Typography>
                  )}
                </Grid>
              )}

              {/* Area */}
              {showArea && show("Area") && (
                <Grid size={{ xs: 12, sm: 6 }}>
                  <CommonAppSelect
                    label={areaLabel}
                    value={selectedAreas}
                    onChange={(e) => handleAreaChange(e.target.value)}
                    multiple
                    options={areas}
                    valueKey="id"
                    labelKey="area_name"
                    error={Boolean(errors.area)}
                    required={req("Area")}
                  />
                  {errors.area && (
                    <Typography sx={errText}>{errors.area}</Typography>
                  )}
                </Grid>
              )}

              {/* Territory */}
              {showTerritory && show("Territory") && (
                <Grid size={{ xs: 12, sm: 6 }}>
                  <CommonAppSelect
                    label={territoryLabel}
                    value={selectedTerritories}
                    onChange={(e) => handleTerritoryChange(e.target.value)}
                    multiple
                    options={territories}
                    valueKey="id"
                    labelKey="ter_name"
                    error={Boolean(errors.territory)}
                    required={req("Territory")}
                  />
                  {errors.territory && (
                    <Typography sx={errText}>{errors.territory}</Typography>
                  )}
                </Grid>
              )}

              {/* Beat Assigned */}
              {showBeat && show("Beat Assigned") && (
                <Grid size={{ xs: 12, sm: 6 }}>
                  <CommonAppSelect
                    label={lbl("Beat Assigned", "Beats Assigned")}
                    value={selectedBeats}
                    onChange={(e) => setSelectedBeats(e.target.value)}
                    multiple
                    options={beats}
                    valueKey="id"
                    labelKey="beat_name"
                    error={Boolean(errors.beat)}
                    required={req("Beat Assigned")}
                  />
                  {errors.beat && (
                    <Typography sx={errText}>{errors.beat}</Typography>
                  )}
                </Grid>
              )}

              {/* Reporting To Type + Reporting To */}
              {(show("Reporting To Type") || show("Reporting To")) && (
                <Grid size={12}>
                  <Box
                    sx={{ display: "flex", gap: 2, alignItems: "flex-start" }}
                  >
                    {show("Reporting To Type") && (
                      <Box sx={{ flex: 1, minWidth: 0 }}>
                        <CommonAppSelect
                          label={lbl("Reporting To Type", "Report To Type")}
                          value={selectedReportType}
                          onChange={(e) =>
                            setSelectedReportType(e.target.value)
                          }
                          options={reportToTypeOptions}
                          disabled={!selectedType}
                          valueKey="id"
                          labelKey="client_alias"
                          error={Boolean(errors.reportType)}
                          required={req("Reporting To Type")}
                        />
                        {errors.reportType && (
                          <Typography sx={errText}>
                            {errors.reportType}
                          </Typography>
                        )}
                      </Box>
                    )}

                    {show("Reporting To") && (
                      <Box sx={{ flex: 1, minWidth: 0 }}>
                        <CommonAppSelect
                          label={lbl("Reporting To", "Reporting To")}
                          value={selectedReportTo}
                          onChange={(e) => setSelectedReportTo(e.target.value)}
                          options={reportToUsers}
                          valueKey="id"
                          labelKey="full_name"
                          disabled={!selectedReportType}
                          required={req("Reporting To")}
                          error={Boolean(errors.reportTo)}
                        />
                        {errors.reportTo && (
                          <Typography sx={errText}>
                            {errors.reportTo}
                          </Typography>
                        )}
                      </Box>
                    )}
                  </Box>
                </Grid>
              )}

              {/* Direct Manager To Type + Direct Manager To */}
              {(show("Direct Manager To Type") ||
                show("Direct Manager To")) && (
                <Grid size={12}>
                  <Box
                    sx={{ display: "flex", gap: 2, alignItems: "flex-start" }}
                  >
                    {show("Direct Manager To Type") && (
                      <Box sx={{ flex: 1, minWidth: 0 }}>
                        <CommonAppSelect
                          label={lbl(
                            "Direct Manager To Type",
                            "Direct Manager To Type",
                          )}
                          value={drMgrType}
                          onChange={(e) => {
                            setDrMgrType(e.target.value);
                            setDrMgrId("");
                            setDrMgrUsers([]);
                          }}
                          options={reportToTypeOptions}
                          disabled={!selectedType}
                          valueKey="id"
                          labelKey="client_alias"
                          error={Boolean(errors.drMgrType)}
                          required={req("Direct Manager To Type")}
                        />
                        {errors.drMgrType && (
                          <Typography sx={errText}>
                            {errors.drMgrType}
                          </Typography>
                        )}
                      </Box>
                    )}

                    {show("Direct Manager To") && (
                      <Box sx={{ flex: 1, minWidth: 0 }}>
                        <CommonAppSelect
                          label={lbl("Direct Manager To", "Direct Manager To")}
                          value={drMgrId}
                          onChange={(e) => setDrMgrId(e.target.value)}
                          options={drMgrUsers}
                          valueKey="id"
                          labelKey="full_name"
                          disabled={!drMgrType}
                          required={req("Direct Manager To")}
                          error={Boolean(errors.drMgrId)}
                        />
                        {errors.drMgrId && (
                          <Typography sx={errText}>{errors.drMgrId}</Typography>
                        )}
                      </Box>
                    )}
                  </Box>
                </Grid>
              )}
            </Grid>

            {Number(flag) === 0 && [0, 1, 2].includes(Number(accStat)) && (
              <Button
                variant="contained"
                sx={{ mt: 2 }}
                disabled={modifyLoading}
                onClick={() => {
                  if (!validate()) {
                    setToast({
                      open: true,
                      message: "Please fix all mandotory fields",
                      severity: "error",
                    });
                    return;
                  }
                  setOpenSaveDialog(true);
                }}
              >
                Add User
              </Button>
            )}
            {Number(flag) === 1 &&
              Number(accStatus) === 0 &&
              Number(sessionId) !== id &&
              [0, 2].includes(Number(accStat)) && (
                <Button
                  variant="contained"
                  sx={{ mt: 2 }}
                  disabled={isUpdateDisabled() || modifyLoading}
                  onClick={() => {
                    if (!validate()) {
                      setToast({
                        open: true,
                        message: "Please fix all mandotory fields",
                        severity: "error",
                      });
                      return;
                    }
                    setOpenSaveDialog(true);
                  }}
                >
                  Update User
                </Button>
              )}
          </Box>
        </Grid>

        <Grid
          size={{ xs: 12, md: 6 }}
          sx={{
            borderLeft: { md: "1px solid #e6e6e6" },
            paddingLeft: { md: 2 },
          }}
        >
          <Box className="bodyDiv">
            <Typography className="headerName">Login Details</Typography>

            <Grid container spacing={2}>
              {/* LEFT SIDE */}
              <Grid size={{ xs: 12, sm: 6 }}>
                {show("User ID") && (
                  <TextField
                    label={lbl("User ID", `${userLabel} Id`)}
                    fullWidth
                    size="small"
                    value={userId}
                    onChange={(e) => {
                      const onlyText = e.target.value.replace(/^\s+/, "");
                      setUserId(onlyText);
                    }}
                    error={Boolean(errors.userId)}
                    helperText={errors.userId}
                    InputProps={{ readOnly: true }}
                    required={req("User ID")}
                  />
                )}

                {show("Password") && (
                  <TextField
                    label={lbl("Password", "Password")}
                    fullWidth
                    size="small"
                    type="password"
                    required={!id && req("Password")}
                    value={password}
                    onChange={(e) => {
                      const onlyText = e.target.value.replace(/\s+/g, "");
                      setPassword(onlyText);
                    }}
                    onBlur={(e) => {
                      const val = e.target.value.trim();

                      // No value entered
                      if (!val) {
                        if (!id && req("Password")) {
                          // ADD USER: password is mandatory
                          setErrors((prev) => ({
                            ...prev,
                            password: `${lbl("Password", "Password")} is required`,
                          }));
                        } else {
                          // UPDATE USER (or optional): clear any stale error
                          setErrors((prev) => {
                            const e2 = { ...prev };
                            delete e2.password;
                            return e2;
                          });
                        }
                        return;
                      }

                      const pwdCheck = checkPasswordValidation(val);
                      setErrors((prev) => {
                        const e2 = { ...prev };
                        if (pwdCheck !== 1) {
                          e2.password = pwdCheck;
                        } else {
                          delete e2.password;
                        }
                        return e2;
                      });
                    }}
                    error={Boolean(errors.password)}
                    helperText={errors.password}
                    sx={{ mt: 2 }}
                  />
                )}

                {show("Confirm Password") && (
                  <TextField
                    label={lbl("Confirm Password", "Confirm Password")}
                    fullWidth
                    size="small"
                    type="password"
                    required={!id && req("Confirm Password")}
                    value={confirmPassword}
                    onChange={(e) => {
                      const onlyText = e.target.value.replace(/\s+/g, "");
                      setConfirmPassword(onlyText);
                    }}
                    onBlur={(e) => {
                      const val = e.target.value.trim();

                      // No value entered
                      if (!val) {
                        if (!id && req("Confirm Password")) {
                          // ADD USER: confirm password is mandatory
                          setErrors((prev) => ({
                            ...prev,
                            confirmPassword: `${lbl("Confirm Password", "Confirm Password")} is required`,
                          }));
                        } else if (password) {
                          // only required once they've started typing a new password
                          setErrors((prev) => ({
                            ...prev,
                            confirmPassword:
                              "Both password fields are required",
                          }));
                        } else {
                          setErrors((prev) => {
                            const e2 = { ...prev };
                            delete e2.confirmPassword;
                            return e2;
                          });
                        }
                        return;
                      }

                      setErrors((prev) => {
                        const e2 = { ...prev };
                        if (password !== val) {
                          e2.confirmPassword =
                            "Password & Confirm Password does not match";
                        } else {
                          delete e2.confirmPassword;
                        }
                        return e2;
                      });
                    }}
                    error={Boolean(errors.confirmPassword)}
                    helperText={errors.confirmPassword}
                    sx={{ mt: 2 }}
                  />
                )}

                {(show("Web Access") || show("App Access")) && (
                  <Typography className="headerName">App Login</Typography>
                )}

                {show("Web Access") && (
                  <Box sx={{ display: "flex", alignItems: "center", mt: 1 }}>
                    <Typography sx={{ width: "120px" }}>
                      {lbl("Web Access", "Web Access")}:
                    </Typography>
                    <label>
                      <input
                        type="radio"
                        checked={webAccess === "yes"}
                        onChange={() => setWebAccess("yes")}
                      />{" "}
                      Yes
                    </label>
                    <label style={{ marginLeft: "15px" }}>
                      <input
                        type="radio"
                        checked={webAccess === "no"}
                        onChange={() => setWebAccess("no")}
                      />{" "}
                      No
                    </label>
                  </Box>
                )}

                {show("App Access") && (
                  <Box sx={{ display: "flex", alignItems: "center", mt: 1 }}>
                    <Typography sx={{ width: "120px" }}>
                      {lbl("App Access", "App Access")}:
                    </Typography>
                    <label>
                      <input
                        type="radio"
                        checked={appAccess === "yes"}
                        onChange={() => setAppAccess("yes")}
                      />{" "}
                      Yes
                    </label>
                    <label style={{ marginLeft: "15px" }}>
                      <input
                        type="radio"
                        checked={appAccess === "no"}
                        onChange={() => setAppAccess("no")}
                      />{" "}
                      No
                    </label>
                  </Box>
                )}

                {id > 0 && (
                  <>
                    {show("App Configured Status") && (
                      <Box
                        sx={{ display: "flex", alignItems: "center", mt: 1 }}
                      >
                        <Typography sx={{ width: "150px" }}>
                          {lbl(
                            "App Configured Status",
                            "App Configured status",
                          )}
                        </Typography>
                        {appConfigStatus === 1 ? (
                          <FaThumbsUp size={28} color="green" />
                        ) : (
                          <FaThumbsDown size={28} color="red" />
                        )}
                      </Box>
                    )}

                    {show("Last Web Login") && (
                      <Box
                        sx={{ display: "flex", alignItems: "center", mt: 1 }}
                      >
                        <Typography>
                          {lbl("Last Web Login", "Last Web Login")}:{" "}
                          {formatDate(lastWebLogin)}
                        </Typography>
                      </Box>
                    )}

                    {show("Last App Login") && (
                      <Box
                        sx={{ display: "flex", alignItems: "center", mt: 1 }}
                      >
                        <Typography>
                          {lbl("Last App Login", "Last App Login")}:{" "}
                          {formatDate(lastAppLogin)}
                        </Typography>
                      </Box>
                    )}

                    {show("Mobile App Version") && (
                      <Box
                        sx={{ display: "flex", alignItems: "center", mt: 1 }}
                      >
                        <Typography>
                          {lbl("Mobile App Version", "Mobile App Version")}:{" "}
                          {appVersion || ""}
                        </Typography>
                      </Box>
                    )}

                    {show("Auth Key") && (
                      <Box
                        sx={{ display: "flex", alignItems: "center", mt: 1 }}
                      >
                        <Typography>
                          {lbl("Auth Key", "Auth Key")}: {authKey || ""}
                        </Typography>
                      </Box>
                    )}

                    {show("App OTP") && (
                      <Box
                        sx={{ display: "flex", alignItems: "center", mt: 1 }}
                      >
                        <Typography>
                          {lbl("App OTP", "OTP")}: {otp || ""}
                        </Typography>
                      </Box>
                    )}
                  </>
                )}
              </Grid>

              {/* RIGHT SIDE */}
              <Grid size={{ xs: 12, sm: 6 }}>
                {show("Choose file") && (
                  <>
                    <img
                      src={previewImage}
                      onError={(e) => {
                        e.target.onerror = null;
                        e.target.src = profile;
                      }}
                      style={{
                        width: "150px",
                        height: "150px",
                        borderRadius: "5px",
                        objectFit: "cover",
                        marginBottom: "10px",
                      }}
                    />

                    <Button variant="outlined" component="label">
                      {lbl("Choose file", "Choose File")}
                      <input
                        type="file"
                        hidden
                        accept="image/*"
                        onChange={handleFileChange}
                      />
                    </Button>

                    <Typography sx={{ mt: 1, mb: 1 }}>
                      {fileName || "No file chosen"}
                    </Typography>
                  </>
                )}

                {Number(appConfigStatus) === 1 &&
                  show("Logout from the App") && (
                    <Button
                      variant="contained"
                      color="error"
                      size="small"
                      sx={{ float: "right", mb: 3 }}
                      onClick={() => showLogoutConfirmation()}
                    >
                      {lbl("Logout from the App", "Logout from App")}
                    </Button>
                  )}

                {/* If user exists */}
                {id > 0 && (
                  <>
                    {show("Date Of Relieving") && (
                      <Box sx={{ mb: 2 }}>
                        <LocalizationProvider dateAdapter={AdapterDayjs}>
                          <DatePicker
                            label={lbl(
                              "Date Of Relieving",
                              "Date Of Relieving",
                            )}
                            format="DD MMM YYYY"
                            maxDate={dayjs()}
                            value={relievingDate ? dayjs(relievingDate) : null}
                            defaultCalendarMonth={dayjs()}
                            placeholder={`Select ${lbl("Date Of Relieving", "Date of Relieving")}`}
                            onChange={(newValue) => {
                              setRelievingDate(
                                newValue ? newValue.format("YYYY-MM-DD") : "",
                              );
                            }}
                            slotProps={{
                              textField: {
                                fullWidth: true,
                                size: "small",
                                required: req("Date Of Relieving"),
                                error: Boolean(errors.relievingDate),
                                helperText: errors.relievingDate,
                              },
                            }}
                          />
                        </LocalizationProvider>
                      </Box>
                    )}

                    {/* Deactivation Type */}
                    {show("Deactivation Type") && (
                      <Box sx={{ mb: 2 }}>
                        <Typography>
                          {lbl("Deactivation Type", "Deactivation Type")}{" "}
                          {req("Deactivation Type") && (
                            <span style={{ color: "#d32f2f" }}>*</span>
                          )}
                        </Typography>

                        <CommonAppSelect
                          value={deactivateType}
                          onChange={(e) => setDeactivateType(e.target.value)}
                          options={[
                            { id: "0", label: "Select" },
                            { id: "1", label: "Resigned" },
                            { id: "2", label: "Terminated" },
                            { id: "3", label: "Absconded" },
                          ]}
                          valueKey="id"
                          labelKey="label"
                          error={Boolean(errors.deactivateType)}
                        />
                        {errors.deactivateType && (
                          <Typography
                            sx={{ color: "#d32f2f", fontSize: "10px", ml: 1 }}
                          >
                            {errors.deactivateType}
                          </Typography>
                        )}
                      </Box>
                    )}

                    {/* Remarks */}
                    {show("Remarks") && (
                      <Box sx={{ mb: 2 }}>
                        <Typography>
                          {lbl("Remarks", "Remarks")}{" "}
                          {req("Remarks") && (
                            <span style={{ color: "#d32f2f" }}>*</span>
                          )}
                        </Typography>
                        <TextField
                          multiline
                          minRows={2}
                          fullWidth
                          size="small"
                          value={deactivateRemarks}
                          onChange={safeTextChange(setDeactivateRemarks)}
                          error={Boolean(errors.deactivateRemarks)}
                          helperText={errors.deactivateRemarks}
                          placeholder={`Enter ${lbl("Remarks", "Remarks")} on Deactivation`}
                        />
                      </Box>
                    )}

                    {/* Deactivate button */}
                    {originalData &&
                      accStatus === 0 &&
                      delFlag === 0 &&
                      [0, 2].includes(Number(accStat)) &&
                      Number(sessionId) !== id && (
                        <Button
                          variant="contained"
                          color="error"
                          size="small"
                          sx={{ float: "right" }}
                          onClick={handleDeactivateClick}
                        >
                          Deactivate
                        </Button>
                      )}
                  </>
                )}
              </Grid>
            </Grid>
          </Box>

          <Box className="bodyDiv" style={{ marginTop: "10px" }}>
            <Typography className="headerName">Access Control</Typography>

            <Grid container spacing={2}>
              {show("Plan Submission Cutoff") && (
                <Grid size={{ xs: 12, sm: 6 }}>
                  <CommonAppSelect
                    label={lbl(
                      "Plan Submission Cutoff",
                      "Plan Submission Cutoff",
                    )}
                    value={planSubCutoff}
                    onChange={(e) => {
                      setPlanSubCutoff(e.target.value);
                      if (e.target.value !== "3" || e.target.value !== "4") {
                        setPsDay("");
                      }
                    }}
                    options={[
                      { id: "0", name: "No Rules" },
                      { id: "1", name: "End of Previous Month" },
                      { id: "2", name: "End of Current Month" },
                      { id: "3", name: "Specific Date Previous Month" },
                      { id: "4", name: "Specific Date Current Month" },
                    ]}
                    valueKey="id"
                    labelKey="name"
                    required={req("Plan Submission Cutoff")}
                  />
                </Grid>
              )}
              {showPlanDay && show("Date of month") && (
                <Grid size={{ xs: 12, sm: 6 }}>
                  <TextField
                    label={lbl("Date of month", "Date of month")}
                    value={psDay}
                    onChange={(e) => {
                      let value = e.target.value.replace(/\D/g, "").slice(0, 2);
                      if (value.startsWith("00")) {
                        setPsDay("");
                        return;
                      }
                      if (value !== "" && Number(value) > 31) {
                        setPsDay("");
                        return;
                      }
                      setPsDay(value);
                    }}
                    onBlur={() => {
                      if (
                        psDay === null ||
                        psDay === "" ||
                        psDay === undefined ||
                        Number(psDay) === 0
                      ) {
                        setPsDay("1");
                      }
                    }}
                    fullWidth
                    size="small"
                    required={req("Date of month")}
                  />
                </Grid>
              )}
              {show("Plan Approval") && (
                <Grid size={{ xs: 12, sm: 6 }}>
                  <CommonAppSelect
                    label={lbl("Plan Approval", "Plan Approval")}
                    value={planApproval}
                    onChange={(e) => setPlanApproval(e.target.value)}
                    options={[
                      { id: "0", name: "Optional" },
                      { id: "1", name: "Mandatory" },
                    ]}
                    valueKey="id"
                    labelKey="name"
                    required={req("Plan Approval")}
                  />
                </Grid>
              )}

              {/* Plan Rescheduling — PHP: rule_plan_reshed (user type >= 6) */}
              {show("Plan Rescheduling") && (
                <Grid size={{ xs: 12, sm: 6 }}>
                  <CommonAppSelect
                    label={lbl("Plan Rescheduling", "Plan Rescheduling")}
                    value={planResched}
                    onChange={(e) => setPlanResched(e.target.value)}
                    options={[
                      { id: "0", name: "Not Allowed" },
                      { id: "1", name: "Allowed" },
                    ]}
                    valueKey="id"
                    labelKey="name"
                    required={req("Plan Rescheduling")}
                  />
                </Grid>
              )}

              {/* Call Objective Type — PHP: rule_call_obj_type (user type >= 6) */}
              {show("Call Objective Type") && (
                <Grid size={{ xs: 12, sm: 6 }}>
                  <CommonAppSelect
                    label={lbl(
                      "Call Objective Type",
                      "Plan Call Objective Type",
                    )}
                    value={callObjType}
                    onChange={(e) => setCallObjType(e.target.value)}
                    options={ENABLE_OPTIONS}
                    valueKey="id"
                    labelKey="name"
                    required={req("Call Objective Type")}
                  />
                </Grid>
              )}

              {/* Call Objective — PHP: rule_call_obj (user type >= 6) */}
              {show("Call Objective") && (
                <Grid size={{ xs: 12, sm: 6 }}>
                  <CommonAppSelect
                    label={lbl("Call Objective", "Plan Call Objective")}
                    value={callObj}
                    onChange={(e) => setCallObj(e.target.value)}
                    options={ENABLE_OPTIONS}
                    valueKey="id"
                    labelKey="name"
                    required={req("Call Objective")}
                  />
                </Grid>
              )}

              {/* Plan Campaign — PHP: rule_plan_camp (user type >= 6) */}
              {show("Plan Campaign") && (
                <Grid size={{ xs: 12, sm: 6 }}>
                  <CommonAppSelect
                    label={lbl("Plan Campaign", "Plan Campaign")}
                    value={planCamp}
                    onChange={(e) => setPlanCamp(e.target.value)}
                    options={ENABLE_OPTIONS}
                    valueKey="id"
                    labelKey="name"
                    required={req("Plan Campaign")}
                  />
                </Grid>
              )}

              {/* Plan VA's — PHP: rule_plan_va (user type >= 6) */}
              {show("Plan VA's") && (
                <Grid size={{ xs: 12, sm: 6 }}>
                  <CommonAppSelect
                    label={lbl("Plan VA's", "Plan VA's")}
                    value={planVa}
                    onChange={(e) => setPlanVa(e.target.value)}
                    options={ENABLE_OPTIONS}
                    valueKey="id"
                    labelKey="name"
                    required={req("Plan VA's")}
                  />
                </Grid>
              )}

              {show("Report Submission Cutoff") && (
                <Grid size={{ xs: 12, sm: 6 }}>
                  <CommonAppSelect
                    label={lbl(
                      "Report Submission Cutoff",
                      "Report Submission Cutoff",
                    )}
                    value={repSubCutoff}
                    onChange={(e) => {
                      const val = e.target.value;
                      setRepSubCutoff(val);

                      if (val === "3" && weekend.length === 0) {
                        setWeekend([1]);
                      } else {
                        setWeekend("");
                      }

                      if (val === "5") {
                        // Restore the original lag day if this field started as "5",
                        // otherwise this is a genuinely new selection → default to 1
                        const restoreValue =
                          originalData &&
                          String(originalData.repSubCutoff) === "5" &&
                          originalData.rsDay
                            ? originalData.rsDay
                            : 1;
                        setRsDay(restoreValue);
                      } else {
                        setRsDay("");
                      }
                    }}
                    options={[
                      { id: "0", name: "No Rules" },
                      { id: "1", name: "Real Time" },
                      { id: "2", name: "End of Day" },
                      { id: "3", name: "End of the Week" },
                      { id: "4", name: "End of the Month" },
                      { id: "5", name: "Standard Lag Days" },
                    ]}
                    valueKey="id"
                    labelKey="name"
                    required={req("Report Submission Cutoff")}
                  />
                </Grid>
              )}
              {showWeekend && show("Weekend Day for Report Submission") && (
                <Grid size={{ xs: 12, sm: 6 }}>
                  <CommonAppSelect
                    label={lbl(
                      "Weekend Day for Report Submission",
                      "Weekend Day",
                    )}
                    value={weekend}
                    onChange={(e) => setWeekend(e.target.value)}
                    options={weekDays} // from API
                    valueKey="id"
                    labelKey="visit_day"
                    required={req("Weekend Day for Report Submission")}
                  />
                </Grid>
              )}

              {showRsDay && show("Standard Lag Day") && (
                <Grid size={{ xs: 12, sm: 6 }}>
                  <TextField
                    label={lbl("Standard Lag Day", "Standard Lag Day")}
                    value={rsDay}
                    onChange={(e) => {
                      let val = e.target.value.replace(/\D/g, ""); // digits only
                      if (val.startsWith("00")) {
                        setRsDay(1);
                        return;
                      }
                      setRsDay(val === "" ? "" : Number(val));
                    }}
                    onBlur={() => {
                      if (
                        rsDay === null ||
                        rsDay === "" ||
                        rsDay === undefined ||
                        Number(rsDay) === 0
                      ) {
                        setRsDay(1);
                      }
                    }}
                    fullWidth
                    size="small"
                    required={req("Standard Lag Day")}
                  />
                </Grid>
              )}

              {/* Event Reporting Inv Amt Entry — PHP: rule_inv_amt (user type >= 6) */}
              {show("Event Reporting Inv Amt Entry") && (
                <Grid size={{ xs: 12, sm: 6 }}>
                  <CommonAppSelect
                    label={lbl(
                      "Event Reporting Inv Amt Entry",
                      "Event Reporting Inv Amt Entry",
                    )}
                    value={eventInvAmt}
                    onChange={(e) => setEventInvAmt(e.target.value)}
                    options={[
                      { id: "0", name: "Not Compulsory" },
                      { id: "1", name: "Compulsory" },
                    ]}
                    valueKey="id"
                    labelKey="name"
                    required={req("Event Reporting Inv Amt Entry")}
                  />
                </Grid>
              )}

              {/* Event Reporting ROI Entry — PHP: rule_roi_amt (user type >= 6) */}
              {show("Event Reporting ROI Entry") && (
                <Grid size={{ xs: 12, sm: 6 }}>
                  <CommonAppSelect
                    label={lbl(
                      "Event Reporting ROI Entry",
                      "Event Reporting ROI Entry",
                    )}
                    value={eventRoiAmt}
                    onChange={(e) => setEventRoiAmt(e.target.value)}
                    options={[
                      { id: "0", name: "Not Compulsory" },
                      { id: "1", name: "Compulsory" },
                    ]}
                    valueKey="id"
                    labelKey="name"
                    required={req("Event Reporting ROI Entry")}
                  />
                </Grid>
              )}

              {/* Coaching Submission Cutoff — PHP: rule_coaching (user type >= 6, not 9 / 11) */}
              {showCoaching && show("Coaching Submission Cutoff") && (
                <Grid size={{ xs: 12, sm: 6 }}>
                  <CommonAppSelect
                    label={lbl(
                      "Coaching Submission Cutoff",
                      "Coaching Submission Cutoff",
                    )}
                    value={coachSubCutoff}
                    onChange={(e) => {
                      const val = e.target.value;
                      setCoachSubCutoff(val);

                      if (val === COACH_WEEKEND_VALUE) {
                        // default to the first weekday, as the PHP select does
                        if (!coachWeekend && weekDays.length > 0) {
                          setCoachWeekend(String(weekDays[0].id));
                        }
                      } else {
                        setCoachWeekend("");
                      }

                      if (val === COACH_LAG_VALUE) {
                        // Restore the original lag day if this field started with the
                        // lag option, otherwise this is a new selection → default to 1
                        const restoreValue =
                          originalData &&
                          String(originalData.coachSubCutoff) ===
                            COACH_LAG_VALUE &&
                          originalData.coachRsDay
                            ? originalData.coachRsDay
                            : 1;
                        setCoachRsDay(restoreValue);
                      } else {
                        setCoachRsDay("");
                      }
                    }}
                    options={COACH_CUTOFF_OPTIONS}
                    valueKey="id"
                    labelKey="name"
                    required={req("Coaching Submission Cutoff")}
                  />
                </Grid>
              )}

              {/* Weekend Day for Coaching Submission — PHP: rule_coaching_weekend */}
              {showCoaching &&
                showCoachWeekend &&
                show("Weekend Day for Coaching Submission") && (
                  <Grid size={{ xs: 12, sm: 6 }}>
                    <CommonAppSelect
                      label={lbl(
                        "Weekend Day for Coaching Submission",
                        "Weekend Day for Coaching",
                      )}
                      value={coachWeekend}
                      onChange={(e) => setCoachWeekend(e.target.value)}
                      options={weekDays}
                      valueKey="id"
                      labelKey="visit_day"
                      required={req("Weekend Day for Coaching Submission")}
                    />
                  </Grid>
                )}

              {/* Coaching Standard Lag Day — PHP: rule_coaching_lag */}
              {showCoaching &&
                showCoachRsDay &&
                show("Coaching Standard Lag Day") && (
                  <Grid size={{ xs: 12, sm: 6 }}>
                    <TextField
                      label={lbl(
                        "Coaching Standard Lag Day",
                        "Standard Coaching Lag Day",
                      )}
                      value={coachRsDay}
                      onChange={(e) => {
                        let val = e.target.value.replace(/\D/g, ""); // digits only
                        if (val === "") {
                          setCoachRsDay("");
                          return;
                        }
                        // PHP: values over 31 (or 00) reset to 1
                        if (val.startsWith("00") || Number(val) > 31) {
                          setCoachRsDay(1);
                          return;
                        }
                        setCoachRsDay(Number(val));
                      }}
                      onBlur={() => {
                        if (
                          coachRsDay === null ||
                          coachRsDay === "" ||
                          coachRsDay === undefined ||
                          Number(coachRsDay) === 0
                        ) {
                          setCoachRsDay(1);
                        }
                      }}
                      fullWidth
                      size="small"
                      required={req("Coaching Standard Lag Day")}
                    />
                  </Grid>
                )}

              {/* Expense Submission Cutoff — PHP: exp_rule_id */}
              {show("Expense Submission Cutoff") && (
                <Grid size={{ xs: 12, sm: 6 }}>
                  <CommonAppSelect
                    label={lbl(
                      "Expense Submission Cutoff",
                      "Expense Submission Cutoff",
                    )}
                    value={expSubCutoff}
                    onChange={(e) => {
                      const val = e.target.value;
                      setExpSubCutoff(val);
                      if (val === "3" && !expWeekend) setExpWeekend("1");
                      if (val === "5" && !expLagDay) setExpLagDay("1");
                      if (val === "6" && !expDate) setExpDate("5");
                    }}
                    options={EXPENSE_CUTOFF_OPTIONS}
                    valueKey="id"
                    labelKey="name"
                    disabled={!canEditExpense}
                    required={req("Expense Submission Cutoff")}
                  />
                </Grid>
              )}

              {/* Weekend Day for Expense Submission — PHP: exp_rule_day */}
              {showExpWeekend && show("Weekend Day for Expense Submission") && (
                <Grid size={{ xs: 12, sm: 6 }}>
                  <CommonAppSelect
                    label={lbl(
                      "Weekend Day for Expense Submission",
                      "Expense Day for Report Submission",
                    )}
                    value={expWeekend}
                    onChange={(e) => setExpWeekend(e.target.value)}
                    options={weekDays}
                    valueKey="id"
                    labelKey="visit_day"
                    disabled={!canEditExpense}
                    required={req("Weekend Day for Expense Submission")}
                  />
                </Grid>
              )}

              {/* Expense Standard Lag Day — PHP: exp_rule_lag */}
              {showExpLag && show("Expense Standard Lag Day") && (
                <Grid size={{ xs: 12, sm: 6 }}>
                  <TextField
                    label={lbl("Expense Standard Lag Day", "Standard Lag Day")}
                    value={expLagDay}
                    onChange={(e) => {
                      const val = e.target.value.replace(/\D/g, ""); // digits only
                      if (val === "") {
                        setExpLagDay("");
                        return;
                      }
                      // over 31 (or 00) resets to 1, as on the PHP page
                      if (val.startsWith("00") || Number(val) > 31) {
                        setExpLagDay("1");
                        return;
                      }
                      setExpLagDay(String(Number(val)));
                    }}
                    onBlur={() => {
                      if (!expLagDay || Number(expLagDay) === 0)
                        setExpLagDay("1");
                    }}
                    fullWidth
                    size="small"
                    disabled={!canEditExpense}
                    required={req("Expense Standard Lag Day")}
                  />
                </Grid>
              )}

              {/* Expense Date of Month — PHP: exp_rule_dt */}
              {showExpDate && show("Expense Date of Month") && (
                <Grid size={{ xs: 12, sm: 6 }}>
                  <TextField
                    label={lbl(
                      "Expense Date of Month",
                      "Date for Prev.Month Expense Cutoff",
                    )}
                    value={expDate}
                    onChange={(e) => {
                      const val = e.target.value.replace(/\D/g, "").slice(0, 2);
                      if (val === "") {
                        setExpDate("");
                        return;
                      }
                      if (val.startsWith("00") || Number(val) > 31) {
                        setExpDate("5");
                        return;
                      }
                      setExpDate(String(Number(val)));
                    }}
                    onBlur={() => {
                      if (!expDate || Number(expDate) === 0) setExpDate("5");
                    }}
                    fullWidth
                    size="small"
                    disabled={!canEditExpense}
                    required={req("Expense Date of Month")}
                  />
                </Grid>
              )}

              {show("Reporting Type") && (
                <Grid size={{ xs: 12, sm: 6 }}>
                  <CommonAppSelect
                    label={lbl("Reporting Type", "Reporting Type")}
                    value={reportType}
                    onChange={(e) => setReportType(e.target.value)}
                    options={[
                      { id: "0", name: "Open" },
                      { id: "1", name: "Daily Without Gaps" },
                    ]}
                    valueKey="id"
                    labelKey="name"
                    required={req("Reporting Type")}
                  />
                </Grid>
              )}

              {show("Data Mode") && (
                <Grid size={{ xs: 12, sm: 6 }}>
                  <CommonAppSelect
                    label={lbl("Data Mode", "Data Mode")}
                    value={dataMode}
                    onChange={(e) => setDataMode(e.target.value)}
                    options={[
                      { id: "0", name: "Online" },
                      { id: "1", name: "Offline: Manual Sync Mode" },
                      { id: "2", name: "Offline - Auto Sync when Online" },
                      { id: "3", name: "Offline - Alternate Mode" },
                    ]}
                    valueKey="id"
                    labelKey="name"
                    required={req("Data Mode")}
                  />
                </Grid>
              )}
              {show("Location Tracking") && (
                <Grid size={{ xs: 12, sm: 6 }}>
                  <CommonAppSelect
                    label={lbl("Location Tracking", "Location Tracking")}
                    value={locationTracking}
                    onChange={(e) => setLocationTracking(e.target.value)}
                    options={[
                      { id: "0", name: "Not Applicable" },
                      { id: "1", name: "Compulsory" },
                      { id: "2", name: "Optional" },
                    ]}
                    valueKey="id"
                    labelKey="name"
                    required={req("Location Tracking")}
                  />
                </Grid>
              )}
              {show("Reporting Selfie") && (
                <Grid size={{ xs: 12, sm: 6 }}>
                  <CommonAppSelect
                    label={lbl("Reporting Selfie", "Reporting Selfie")}
                    value={selfie}
                    onChange={(e) => setSelfie(e.target.value)}
                    options={[
                      { id: "0", name: "Not Applicable" },
                      { id: "1", name: "Compulsory" },
                      { id: "2", name: "Optional" },
                    ]}
                    valueKey="id"
                    labelKey="name"
                    required={req("Reporting Selfie")}
                  />
                </Grid>
              )}
              {show("Photo Media") && (
                <Grid size={{ xs: 12, sm: 6 }}>
                  <CommonAppSelect
                    label={lbl("Photo Media", "Photo Media")}
                    value={photoMedia}
                    onChange={(e) => setPhotoMedia(e.target.value)}
                    options={PHOTO_MEDIA_OPTIONS}
                    valueKey="id"
                    labelKey="name"
                    required={req("Photo Media")}
                  />
                </Grid>
              )}

              {show("Account Creation") && (
                <Grid size={{ xs: 12, sm: 6 }}>
                  <CommonAppSelect
                    label={lbl("Account Creation", "Account Creation")}
                    value={accountCreation}
                    onChange={(e) => setAccountCreation(e.target.value)}
                    options={ACCOUNT_CREATION_OPTIONS}
                    valueKey="id"
                    labelKey="name"
                    required={req("Account Creation")}
                  />
                </Grid>
              )}

              {show("Event Rule") && (
                <Grid size={{ xs: 12, sm: 6 }}>
                  <CommonAppSelect
                    label={lbl("Event Rule", "Event Rule")}
                    value={eventRule}
                    onChange={(e) => setEventRule(e.target.value)}
                    options={EVENT_RULE_OPTIONS}
                    valueKey="id"
                    labelKey="name"
                    required={req("Event Rule")}
                  />
                </Grid>
              )}

              {show("Expense Total Calls") && (
                <Grid size={{ xs: 12, sm: 6 }}>
                  <TextField
                    label={lbl("Expense Total Calls", "Expense Total Calls")}
                    value={expCallCnt}
                    onChange={(e) => {
                      const val = e.target.value.replace(/\D/g, ""); // digits only
                      if (val === "") {
                        setExpCallCnt("");
                        return;
                      }
                      if (val.startsWith("0")) return; // no 0 / leading zeros
                      setExpCallCnt(val);
                    }}
                    fullWidth
                    size="small"
                    disabled={!canEditExpense}
                    error={Boolean(errors.expCallCnt)}
                    helperText={errors.expCallCnt}
                    inputProps={{
                      inputMode: "numeric",
                      pattern: "[0-9]*",
                      maxLength: 6,
                    }}
                    required={req("Expense Total Calls")}
                  />
                </Grid>
              )}

              {show("Team Rule") && (
                <Grid size={{ xs: 12, sm: 6 }}>
                  <CommonAppSelect
                    label={lbl("Team Rule", "Team Rule")}
                    value={teamRule}
                    onChange={(e) => setTeamRule(e.target.value)}
                    options={TEAM_RULE_OPTIONS}
                    valueKey="id"
                    labelKey="name"
                    required={req("Team Rule")}
                  />
                </Grid>
              )}

              {show("Attendence") && (
                <Grid size={{ xs: 12, sm: 6 }}>
                  <CommonAppSelect
                    label={lbl("Attendence", "Attendance")}
                    value={attendance}
                    onChange={(e) => setAttendance(e.target.value)}
                    options={[
                      { id: "0", name: "Not Compulsory" },
                      { id: "1", name: "Compulsory" },
                    ]}
                    valueKey="id"
                    labelKey="name"
                    required={req("Attendence")}
                  />
                </Grid>
              )}
              {show("Weekly Off") && (
                <Grid size={{ xs: 12, sm: 6 }}>
                  <CommonAppSelect
                    label={lbl("Weekly Off", "Weekly Off")}
                    value={weeklyOff}
                    onChange={(e) => setWeeklyOff(e.target.value)}
                    options={weekDays}
                    multiple
                    valueKey="id"
                    labelKey="visit_day"
                    required={req("Weekly Off")}
                  />
                </Grid>
              )}
              {/* HCP Call Rate (user types 8, 9, 10 only) */}
              {show("HCP Call Rate") && (
                <Grid size={{ xs: 12, sm: 6 }}>
                  <TextField
                    label={lbl("HCP Call Rate", "HCP Call Rate")}
                    fullWidth
                    size="small"
                    value={hcpRate}
                    onChange={numericChange(setHcpRate)}
                    error={Boolean(errors.hcpRate)}
                    helperText={errors.hcpRate}
                    inputProps={{ inputMode: "decimal" }}
                    required={req("HCP Call Rate")}
                  />
                </Grid>
              )}

              {/* POS Call Rate (user types 8, 9, 10 only) */}
              {show("POS Call Rate") && (
                <Grid size={{ xs: 12, sm: 6 }}>
                  <TextField
                    label={lbl("POS Call Rate", "POS Call Rate")}
                    fullWidth
                    size="small"
                    value={posRate}
                    onChange={numericChange(setPosRate)}
                    error={Boolean(errors.posRate)}
                    helperText={errors.posRate}
                    inputProps={{ inputMode: "decimal" }}
                    required={req("POS Call Rate")}
                  />
                </Grid>
              )}

              {/* Coaching Target (hidden for user types 9 and 11) */}
              {showCoaching && show("Coaching Target") && (
                <Grid size={{ xs: 12, sm: 6 }}>
                  <TextField
                    label={lbl("Coaching Target", "Coaching Target")}
                    fullWidth
                    size="small"
                    value={coachingTgt}
                    onChange={numericChange(setCoachingTgt)}
                    error={Boolean(errors.coachingTgt)}
                    helperText={errors.coachingTgt}
                    inputProps={{ inputMode: "decimal" }}
                    required={req("Coaching Target")}
                  />
                </Grid>
              )}
            </Grid>
          </Box>
        </Grid>
      </Grid>

      <Dialog
        open={openDeactivateDialog}
        onClose={() => setOpenDeactivateDialog(false)}
      >
        <DialogTitle>Confirm Deactivation</DialogTitle>

        <DialogContent>
          <Typography>
            Are you sure you want to DEACTIVATE {fullName} {lastName}?
          </Typography>
        </DialogContent>

        <DialogActions>
          <Button
            onClick={() => setOpenDeactivateDialog(false)}
            variant="outlined"
          >
            Cancel
          </Button>

          <Button
            onClick={handleConfirmDeactivate}
            variant="contained"
            color="error"
          >
            Yes, Deactivate
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={openSaveDialog} onClose={() => setOpenSaveDialog(false)}>
        <DialogTitle>Confirmation</DialogTitle>

        <DialogContent>
          <Typography>
            {id
              ? "Are you sure want to Update this User?"
              : "Are you sure want to save this User?"}
          </Typography>
        </DialogContent>

        <DialogActions>
          <Button variant="outlined" onClick={() => setOpenSaveDialog(false)}>
            Cancel
          </Button>

          <Button
            variant="contained"
            disabled={modifyLoading}
            onClick={() => {
              handleSubmit();
            }}
          >
            Yes
          </Button>
        </DialogActions>
      </Dialog>

      <Snackbar
        open={toast.open}
        on={6000}
        onClose={() => setToast({ ...toast, open: false })}
        anchorOrigin={{ vertical: "top", horizontal: "center" }}
      >
        <Alert
          onClose={() => setToast({ ...toast, open: false })}
          severity={toast.severity}
          sx={{ width: "100%" }}
        >
          {toast.message}
        </Alert>
      </Snackbar>
      <ConfirmationDialog
        open={confirmationDialog.open}
        onClose={closeConfirmationDialog}
        onConfirm={confirmationDialog.onConfirm}
        title={confirmationDialog.title}
        message={confirmationDialog.message}
        confirmText={confirmationDialog.confirmText}
        cancelText={confirmationDialog.cancelText}
        loading={modifyLoading}
        confirmColor={confirmationDialog.confirmColor}
      />
    </Layout>
  );
}

export default AddUser;
