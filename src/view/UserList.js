import React, { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import {
  Box,
  Grid,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Button,
  Dialog,
  DialogContent,
  DialogActions,
  IconButton,
  Typography,
  TextField,
} from "@mui/material";
import { useNavigate, useParams } from "react-router-dom";
import api from "../services/api";
import DataTable from "../utils/dataTable";
import Layout from "../layout";
import { FaMobileAlt, FaEdit, FaTrash } from "react-icons/fa";
import "../assets/css/accountMas.css";
import dayjs from "dayjs";
import useToast from "../utils/useToast";
import { DownloadNoCell } from ".././utils/xlsnoCellsDownload/DownloadNoCell";
import ConfirmationDialog from "../utils/confirmDialog";
import CloseIcon from "@mui/icons-material/Close";
import profile from "../assets/images/profile.jpg";
import { FaThumbsUp, FaThumbsDown } from "react-icons/fa";
import { AdapterDayjs } from "@mui/x-date-pickers/AdapterDayjs";
import { LocalizationProvider } from "@mui/x-date-pickers/LocalizationProvider";
import { DatePicker } from "@mui/x-date-pickers/DatePicker";
import { jwtDecode } from "jwt-decode";
import usePageTitle from "../services/usePageTitle";

// master_label_mas.master_id for "Users"
const USER_MASTER_ID = 1;

function UserList() {
  const location = useLocation();
  const navigate = useNavigate();
  const params = useParams();

  // ---------------- STATE ----------------
  const [userTypeList, setUserTypeList] = useState([]);
  const [deptList, setDeptList] = useState([]);
  const [zoneList, setZoneList] = useState([]);
  const [regionList, setRegionList] = useState([]);
  const [areaList, setAreaList] = useState([]);
  const [terList, setTerList] = useState([]);
  const [userDialog, setUserDialog] = useState(false);
  const [previewImage, setPreviewImage] = useState(profile);
  const [dialogData, setDialogData] = useState([]);
  const [dialogActiveStat, setDialogActiveStat] = useState(0);
  // Tracks the user's actual current status as fetched from the server —
  // kept separate from dialogActiveStat, which is just the Status select's
  // (user-changeable) value. Used to hide "Deactivate User" once the account
  // is already inactive, even if the select itself is showing "In Active".
  const [currentAccStat, setCurrentAccStat] = useState(0);
  const [tableData, setTableData] = useState([]);
  const [progress, setProgress] = useState(null);
  const [sesUserId, setSesUserId] = useState(null);
  const [tableLoading, setTableLoading] = useState(true);
  const toast = useToast();
  const [modifyLoading, setModifyLoading] = useState(false);
  const [filters, setFilters] = useState({
    userType: 0,
    dept: 0,
    zone: 0,
    region: 0,
    area: 0,
    territory: 0,
    channel: 0,
  });

  const [accStat, setAccStat] = useState(null);
  const [userType, setUserType] = useState(null);

  // ── dynamic field config from master_label_mas (master_id = 1) ──
  //    fieldConfig["First Name"] = { label, show, required }
  const [fieldConfig, setFieldConfig] = useState({});

  // true when the label is visible in master_label_mas
  const show = (key) => !!fieldConfig[key]?.show;
  // alias label from master_label_mas with a fallback
  const lbl = (key, fallback) => fieldConfig[key]?.label || fallback;
  // true when the label is visible AND mandatory_stat = 1 (0 = not mandatory)
  const req = (key) => !!fieldConfig[key]?.show && !!fieldConfig[key]?.required;

  // labels derived from masterPanel with fallbacks
  const businessLabel = lbl("Business Unit", "Business Unit");
  const departmentLabel = lbl("Department", "Department");
  const zonelabel = lbl("Zone", "Zone");
  const regLabel = lbl("Region", "Region");
  const areaLabel = lbl("Area", "Area");
  const territoryLabel = lbl("Territory", "Territory");
  const userLabel = "Users"; // no "Users" module row in getmasterLabelMas, so it stays fixed
  usePageTitle(`${userLabel} List`);

  // ── Deactivation form state (controlled — mirrors AddUser.jsx) ──
  const [relievingDate, setRelievingDate] = useState("");
  const [deactivateType, setDeactivateType] = useState("0");
  const [deactivateRemarks, setDeactivateRemarks] = useState("");
  const [deactivateErrors, setDeactivateErrors] = useState({});

  // ---------------- DYNAMIC FORM ----------------
  useEffect(() => {
    const loadDynamicForm = async () => {
      try {
        const res = await api.post("/getmasterLabelMas", {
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
    const token = localStorage.getItem("session-token");
    if (token) {
      try {
        let decoded = jwtDecode(token);
        setUserType(decoded.user_type);
        setSesUserId(decoded.user_id);
      } catch (err) {
        console.log(err);
      }
    }
  }, []);

  useEffect(() => {
    const resolveAccStat = async () => {
      try {
        const res = await api.post("/getAccStat", {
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

  const showDeleteConfirmation = (row) => {
    showConfirmationDialog({
      title: "Confirmation",
      message: "Are you sure you want to delete this record?",
      confirmText: "OK",
      cancelText: "Close",
      confirmColor: "primary",
      onConfirm: () => handleDelete(row),
    });
  };

  // ---------------- DECODE ----------------
  const decode = (val) => {
    try {
      return Number(atob(val));
    } catch {
      return 0;
    }
  };

  const decodedParams = {
    userType: decode(params.userType),
    dept: decode(params.dept),
    zone: decode(params.zone),
    region: decode(params.reg),
    area: decode(params.area),
    territory: decode(params.ter),
    channel: decode(params.channel),
  };

  // ---------------- INITIAL DATA ----------------
  useEffect(() => {
    fetchUserTypes();
    fetchDept();
    fetchZones();
  }, []);

  const fetchUserTypes = async () => {
    try {
      const res = await api.post("/getUserTypeMas");
      setUserTypeList(res.data.data || []);
    } catch (err) {
      console.log("fetchuser type err", err);
    }
  };

  const fetchDept = async () => {
    try {
      const res = await api.post("/dept");
      setDeptList(res.data.data || []);
    } catch (err) {
      console.log("fetch dept err", err);
    }
  };

  const fetchZones = async () => {
    try {
      const res = await api.post("/getZoneData");
      setZoneList(res.data.data || []);
    } catch (err) {
      console.log("fetch zone lis err", err);
    }
  };

  // ---------------- CASCADE ----------------
  const fetchRegions = async (zoneId) => {
    try {
      const res = await api.post("/getRegionData", { zoneId });
      setRegionList(res.data.data || []);
    } catch (err) {
      console.log("fetch Region list err", err);
    }
  };

  const fetchAreas = async (regionId) => {
    try {
      const res = await api.post("/areaData", { reqionId: regionId });
      setAreaList(res.data.data || []);
    } catch (err) {
      console.log("fetch areas err", err);
    }
  };

  const fetchTerritory = async (areaId) => {
    try {
      const res = await api.post("/getTerriTb", { area_id: areaId });
      setTerList(res.data.data || []);
    } catch (err) {
      console.log("fetch territory Error", err);
    }
  };

  // ---------------- PREFILL ----------------
  useEffect(() => {
    setFilters({
      userType: decodedParams.userType,
      dept: decodedParams.dept,
      zone: decodedParams.zone,
      region: decodedParams.region,
      area: decodedParams.area,
      territory: decodedParams.territory,
      channel: decodedParams.channel,
    });
  }, [params]);

  // ---------------- CASCADE LOAD ----------------
  useEffect(() => {
    if (decodedParams.zone) fetchRegions(decodedParams.zone);
  }, [decodedParams.zone]);

  useEffect(() => {
    if (decodedParams.region) fetchAreas(decodedParams.region);
  }, [decodedParams.region]);

  useEffect(() => {
    if (decodedParams.area) fetchTerritory(decodedParams.area);
  }, [decodedParams.area]);

  // ---------------- HANDLE CHANGE ----------------
  const handleChange = (key, value) => {
    if (key === "zone") {
      setFilters((prev) => ({
        ...prev,
        zone: value,
        region: 0,
        area: 0,
        territory: 0,
      }));
      if (value > 0) {
        fetchRegions(value);
      }
      setRegionList([]);
      setAreaList([]);
      setTerList([]);
      return;
    }

    if (key === "region") {
      setFilters((prev) => ({
        ...prev,
        region: value,
        area: 0,
        territory: 0,
      }));
      if (value > 0) {
        fetchAreas(value);
      }
      setAreaList([]);
      setTerList([]);
      return;
    }

    if (key === "area") {
      setFilters((prev) => ({
        ...prev,
        area: value,
        territory: 0,
      }));
      if (value > 0) {
        fetchTerritory(value);
      }
      setTerList([]);
      return;
    }

    // userType, dept, channel etc — no cascade
    setFilters((prev) => ({ ...prev, [key]: value }));
  };

  // ---------------- LOAD ----------------
  const handleLoad = () => {
    const encode = (val) => btoa(val || 0);

    navigate(
      `/Users/users_list/${encode(filters.userType)}/${encode(
        filters.dept,
      )}/${encode(filters.zone)}/${encode(filters.region)}/${encode(
        filters.area,
      )}/${encode(filters.territory)}/${encode(filters.channel)}`,
    );
  };

  // ---------------- AUTO LOAD TABLE ----------------
  useEffect(() => {
    const payload = {
      userType: decodedParams.userType || 0,
      dept: decodedParams.dept || 0,
      zone: decodedParams.zone || 0,
      region: decodedParams.region || 0,
      area: decodedParams.area || 0,
      territory: decodedParams.territory || 0,
      channel: decodedParams.channel || 0,
    };

    fetchTable(payload);
  }, [params]);

  const fetchTable = async (payload) => {
    try {
      setTableLoading(true);
      const res = await api.post("/userList", payload);

      setTableData(
        (res.data.data || []).map((item, i) => ({
          ...item,
          sl: i + 1,
        })),
      );
    } catch (err) {
      console.log("fetch userList Error", err);
    } finally {
      setTableLoading(false);
    }
  };

  // Re-fetch the table using the currently decoded route params (used after
  // deactivate/delete so the row's status updates without a manual reload).
  const refreshTable = () => {
    fetchTable({
      userType: decodedParams.userType || 0,
      dept: decodedParams.dept || 0,
      zone: decodedParams.zone || 0,
      region: decodedParams.region || 0,
      area: decodedParams.area || 0,
      territory: decodedParams.territory || 0,
      channel: decodedParams.channel || 0,
    });
  };

  // ---------------- TABLE ----------------
  const formatDate = (date) => {
    if (!date) return "-";
    const d = new Date(date);
    if (isNaN(d)) return "-";
    if (d.getFullYear() <= 1900) return "-";

    return d.toLocaleDateString("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  };

  /* ---------- table columns: each data column shows only when its label is visible in master_label_mas ---------- */
  const columns = [
    {
      field: "sl",
      headerName: "#",
      width: 10,
      sortable: true,
      renderCell: ({ value }) => <span className="sl-cell">{value}</span>,
    },
    ...(show("First Name")
      ? [
          {
            field: "name",
            headerName: lbl("First Name", "Name"),
            width: 200,
            sortable: true,
            renderCell: ({ row }) => {
              const isAppActive = row.app_stat === 1;

              return (
                <div style={{ display: "flex", flexDirection: "column" }}>
                  <div
                    style={{ display: "flex", alignItems: "center", gap: 6 }}
                  >
                    <FaMobileAlt color={isAppActive ? "green" : "red"} />

                    <span
                      style={{
                        cursor: "pointer",
                        color: "#1A1917",
                        fontWeight: 500,
                      }}
                      onClick={() => handleUserClick(row)}
                    >
                      {row.full_name}
                    </span>
                  </div>

                  {show("Designation") && (
                    <span style={{ fontSize: 12, marginLeft: "10%" }}>
                      {row.user_desig} | {row.bu_name}
                    </span>
                  )}
                </div>
              );
            },
          },
        ]
      : []),
    ...(show("Department")
      ? [
          {
            field: "dep_name",
            headerName: lbl("Department", departmentLabel),
            sortable: true,
            width: 70,
          },
        ]
      : []),
    ...(show("Territory")
      ? [
          {
            field: "ter_name",
            headerName: `${lbl("Territory", territoryLabel)} Details`,
            sortable: true,
            width: 200,
            truncateTooltip: true,
          },
        ]
      : []),
    ...(show("Reporting To")
      ? [
          {
            field: "repto_name",
            headerName: lbl("Reporting To", "Reporting To"),
            sortable: true,
            truncateTooltip: true,
            renderCell: ({ row }) => row.repto_name || "-",
          },
        ]
      : []),
    ...(show("Email")
      ? [
          {
            field: "email_id",
            headerName: lbl("Email", "Email ID"),
            width: 100,
            sortable: true,
            renderCell: ({ row }) => row.email_id || "-",
          },
        ]
      : []),
    ...(show("Mobile")
      ? [
          {
            field: "mob_no",
            headerName: lbl("Mobile", "Mobile No."),
            width: 100,
            sortable: true,
            renderCell: ({ row }) => row.mob_no || "-",
          },
        ]
      : []),
    ...(show("Date Of Birth")
      ? [
          {
            field: "emp_dob",
            headerName: lbl("Date Of Birth", "Date of Birth"),
            sortable: true,
            width: 100,
            renderCell: ({ row }) => formatDate(row.emp_dob),
          },
        ]
      : []),
    ...(show("Date Of Joining")
      ? [
          {
            field: "emp_doj",
            headerName: lbl("Date Of Joining", "Date of Joining"),
            width: 100,
            sortable: true,
            renderCell: ({ row }) => formatDate(row.emp_doj),
          },
        ]
      : []),
    {
      field: "status",
      headerName: "Status",
      width: 100,
      sortable: true,
      renderCell: ({ row }) => {
        const isInactive = row.acc_stat === 1;

        return (
          <span className={`status-chip ${isInactive ? "inactive" : "active"}`}>
            {isInactive ? "Inactive" : "Active"}
          </span>
        );
      },
    },

    {
      field: "action",
      headerName: "Action",
      width: 50,
      renderCell: ({ row }) => (
        <div style={{ display: "flex", gap: 12 }}>
          <div className="editBtn actionBtn">
            <FaEdit
              style={{ cursor: "pointer" }}
              onClick={() => handleEdit(row)}
            />
          </div>
          {Number(userType) === 2 && [0, 2].includes(Number(accStat)) && (
            <div className="dltBtn actionBtn">
              <FaTrash
                style={{ cursor: "pointer", color: "red" }}
                onClick={() => showDeleteConfirmation(row)}
              />
            </div>
          )}
        </div>
      ),
    },
  ];

  /* ---------- excel columns: same visibility and aliases, no cell renderers ---------- */
  const ExcelColumn = [
    { field: "sl", headerName: "#" },
    ...(show("First Name")
      ? [{ field: "full_name", headerName: lbl("First Name", "Name") }]
      : []),
    ...(show("Designation")
      ? [{ field: "user_desig", headerName: lbl("Designation", "Designation") }]
      : []),
      ...(show("Business Unit")
  ? [{ field: "bu_name", headerName: businessLabel }]
  : []),
    ...(show("Department")
      ? [{ field: "dep_name", headerName: lbl("Department", departmentLabel) }]
      : []),
    ...(show("Zone")
      ? [{ field: "zone_name", headerName: lbl("Zone", zonelabel) }]
      : []),
    ...(show("Region")
      ? [{ field: "reg_name", headerName: lbl("Region", regLabel) }]
      : []),
    ...(show("Territory")
      ? [
          {
            field: "ter_name",
            headerName: `${lbl("Territory", territoryLabel)} Details`,
          },
        ]
      : []),
    ...(show("Address")
      ? [{ field: "user_addr", headerName: lbl("Address", "Address") }]
      : []),
    ...(show("Reporting To")
      ? [
          {
            field: "repto_name",
            headerName: lbl("Reporting To", "Reporting To"),
          },
        ]
      : []),
    ...(show("Email")
      ? [{ field: "email_id", headerName: lbl("Email", "Email ID") }]
      : []),
    ...(show("Mobile")
      ? [{ field: "mob_no", headerName: lbl("Mobile", "Mobile No.") }]
      : []),
    ...(show("Date Of Birth")
      ? [
          {
            field: "emp_dob",
            headerName: lbl("Date Of Birth", "Date of Birth"),
            type: "date",
          },
        ]
      : []),
    ...(show("Date Of Joining")
      ? [
          {
            field: "emp_doj",
            headerName: lbl("Date Of Joining", "Date of Joining"),
            type: "date",
          },
        ]
      : []),
    { field: "acc_stat", headerName: "Status" },
  ];

  const handleUserClick = async (row) => {
    try {
      setDialogData([]);
      setPreviewImage(profile);
      setUserDialog(true);
      setDialogActiveStat(0);
      setDeactivateErrors({});

      let response = await api.post("/getUserData", { id: row.user_id });
      let resUserData = Array.isArray(response.data.data)
        ? response.data.data
        : [];
      setDialogData(resUserData);

      const d = resUserData[0];

      const imageUpl = d?.image_upl;
      setPreviewImage(
        imageUpl ? `${process.env.REACT_APP_PROFILE_URL}/${imageUpl}` : profile,
      );

      // ── Prefill Status + deactivation fields from fetched user data ──
      const fetchedStat = Number(d?.acc_stat) === 1 ? 1 : 0;
      setDialogActiveStat(fetchedStat);
      setCurrentAccStat(fetchedStat);

      const invalidDates = [
        "1900-01-01",
        "1970-01-01",
        "0000-00-00",
        "1899-12-31",
      ];
      const relievingDateStr = d?.emp_reliev_dt
        ? d.emp_reliev_dt.split("T")[0]
        : "";
      setRelievingDate(
        relievingDateStr && !invalidDates.includes(relievingDateStr)
          ? relievingDateStr
          : "",
      );
      setDeactivateType(String(d?.deact_type || "0"));
      setDeactivateRemarks(d?.deact_rem || "");
    } catch (err) {
      console.log("fetch user DialogData err", err);
    }
  };

  const handleEdit = (row) => {
    const id = btoa(row.user_id);
    navigate(`/users/adminUserNew/${id}`);
  };

  const handleDelete = async (row) => {
    try {
      setModifyLoading(true);
      let payload = {
        user_id: row.user_id,
      };
      let response = await api.post("/userDelete", payload);
      if (response.data.status === 200) {
        toast.success(response.data.message);
        navigate("/Users/users_list");
      } else {
        toast.error(response.data.message);
      }
    } catch (err) {
      console.log("delete Error", err);
    } finally {
      setModifyLoading(false);
      closeConfirmationDialog();
    }
  };

  // ── Deactivate user (from the user detail dialog) ──
  // Only fields that are visible in master_label_mas are validated.
  const validateDeactivation = () => {
    let temp = {};

    if (req("Date Of Relieving") && !relievingDate)
      temp.relievingDate = `${lbl("Date Of Relieving", "Date of Relieving")} is required`;
    if (req("Deactivation Type") && (!deactivateType || deactivateType === "0"))
      temp.deactivateType = `Please select ${lbl("Deactivation Type", "deactivation type")}`;
    if (req("Remarks") && !deactivateRemarks.trim())
      temp.deactivateRemarks = `${lbl("Remarks", "Remarks")} are required`;

    setDeactivateErrors(temp);

    return Object.keys(temp).length === 0;
  };

  const handleDeactivateClick = () => {
    if (!validateDeactivation()) return;

    const name =
      `${dialogData[0]?.first_name || ""} ${dialogData[0]?.last_name || ""}`.trim();

    showConfirmationDialog({
      title: "Confirmation",
      message: `Are you sure you want to Deactivate ${name}?`,
      confirmText: "Yes, Deactivate",
      cancelText: "Cancel",
      confirmColor: "error",
      onConfirm: handleConfirmDeactivate,
    });
  };

  const handleConfirmDeactivate = async () => {
    try {
      setModifyLoading(true);

      const payload = {
        user_id: dialogData[0]?.id,
        dor: relievingDate,
        deact_type: deactivateType,
        deactRemarks: deactivateRemarks,
      };

      const res = await api.post("/userDeactivate", payload);

      if (res.data.status === 200) {
        toast.success(res.data.message || "User deactivated successfully");
        setCurrentAccStat(1);
        setUserDialog(false);
        refreshTable();
      } else {
        toast.error(res.data.message || "Failed to deactivate user");
      }
    } catch (err) {
      console.log("deactivate Error", err);
      toast.error("Server error while deactivating user");
    } finally {
      setModifyLoading(false);
      closeConfirmationDialog();
    }
  };

  // ── Logout user from the App (from the user detail dialog) ──
  const showLogoutConfirmation = () => {
    const name =
      `${dialogData[0]?.first_name || ""} ${dialogData[0]?.last_name || ""}`.trim();

    showConfirmationDialog({
      title: "Confirmation",
      message: `Are you sure you want ${name} to Logout from app?`,
      confirmText: "OK",
      cancelText: "Close",
      confirmColor: "primary",
      onConfirm: handleAppLogout,
    });
  };

  const handleAppLogout = async () => {
    try {
      setModifyLoading(true);

      const res = await api.post("/logoutApp", { user_id: dialogData[0]?.id });

      if (res.data.success) {
        const name =
          `${dialogData[0]?.first_name || ""} ${dialogData[0]?.last_name || ""}`.trim();
        toast.success(`${name} has been Logged Out!`);

        // Refresh dialog data to reflect updated app_stat
        const response = await api.post("/getUserData", {
          id: dialogData[0]?.id,
        });
        const resUserData = Array.isArray(response.data.data)
          ? response.data.data
          : [];
        setDialogData(resUserData);
      } else {
        toast.error(res.data.message || "Logout failed");
      }
    } catch (err) {
      console.log("logout Error", err);
      toast.error("Server error during logout");
    } finally {
      setModifyLoading(false);
      closeConfirmationDialog();
    }
  };

  const handleAddNew = () => {
    navigate("/users/adminUserNew");
  };

  const handleExcel = () => {
    try {
      const safeColumns = ExcelColumn.map(
        ({ renderCell, renderHeader, ...rest }) => rest,
      );
      const invalidDates = [
        "1900-01-01",
        "1970-01-01",
        "0000-00-00",
        "1899-12-31",
      ];
      const dojChanges = tableData.map((val) => ({
        ...val,
        emp_dob: val.emp_dob ? val.emp_dob.split("T")[0] : null,
        emp_doj: val.emp_doj ? val.emp_doj.split("T")[0] : null,
      }));
      const excelData = dojChanges.map((val) => ({
        ...val,
        acc_stat: val.acc_stat === 1 ? "Inactive" : "Active",
        // name: `${val.first_name ? val.first_name : ""} ${val.last_name ? val.last_name : ''}`,
        emp_dob:
          val.emp_dob && !invalidDates.includes(val.emp_dob)
            ? dayjs(val.emp_dob).format("DD-MMM-YYYY")
            : "-",
        emp_doj:
          val.emp_doj && !invalidDates.includes(val.emp_doj)
            ? dayjs(val.emp_doj).format("DD-MMM-YYYY")
            : "-",
      }));
      let filename = `User-Details-${dayjs().format("DD-MMM-YYYY")}`;
      DownloadNoCell(
        excelData,
        safeColumns,
        filename,
        setProgress,
        toast,
        "User_Details",
      );
    } catch (err) {
      console.log("Excel Export err", err);
    }
  };

  /* ---------- dialog header text pieces (only visible labels) ---------- */
  const d0 = dialogData[0];

  const empStatusText =
    d0?.emp_stat_id === 1
      ? "Trainee"
      : d0?.emp_stat_id === 2
        ? "Probation"
        : d0?.emp_stat_id === 3
          ? "Confirmed"
          : "";

  const empTypeText =
    d0?.emp_type_id === 3
      ? "Franchisee"
      : d0?.emp_type_id === 1
        ? "On Roll"
        : d0?.emp_type_id === 2
          ? "Outsourced"
          : "";

  const headerLine1 = [
    show("Designation") && d0?.user_desig ? d0.user_desig : null,
    show("Employee Code")
      ? `${lbl("Employee Code", "Emp Code")}: ${d0?.emp_code || ""}`
      : null,
    show("Employee Status") && empStatusText ? empStatusText : null,
  ]
    .filter(Boolean)
    .join(" | ");

  const headerLine2 = [
    show("Date Of Joining")
      ? `${lbl("Date Of Joining", "DOJ")}: ${d0?.emp_doj ? dayjs(d0.emp_doj).format("DD-MMM-YYYY") : ""}`
      : null,
    show("Employee Type") && empTypeText ? empTypeText : null,
  ]
    .filter(Boolean)
    .join(" | ");

  const headerLine3 = [
    show("Mobile") ? `${lbl("Mobile", "Mobile")}: ${d0?.mob_no || ""}` : null,
    show("Email") ? `${lbl("Email", "Email")}: ${d0?.email_id || ""}` : null,
  ]
    .filter(Boolean)
    .join("   ");

  const showOtpRow = show("App OTP") || show("Auth Key");

  return (
    <Layout
      breadcrumb={[
        { label: "Home", path: "/" },
        { label: "Master", path: location.pathname },
        { label: "Users", path: location.pathname },
        { label: `${userLabel} List` },
      ]}
    >
      <Box
        p={2}
        sx={{ borderRadius: 1 }}
        display="flex"
        flexDirection="column"
        gap={2}
      >
        <Box>
          <h1 className="mainTitle">{userLabel} List</h1>
        </Box>
        <Grid
          container
          spacing={2}
          sx={{
            background: "#fff",
            borderRadius: "10px",
            boxShadow:
              "0 1px 3px rgba(0,0,0,0.07), 0 4px 12px rgba(0,0,0,0.04)",
            padding: "16px 18px",
          }}
        >
          {/* USER TYPE */}
          {show("User Type") && (
            <Grid size={{ xs: 12, md: 2, lg: 2 }}>
              <FormControl fullWidth size="small">
                <InputLabel>{lbl("User Type", `${userLabel} Type`)}</InputLabel>
                <Select
                  value={filters.userType || 0}
                  label={lbl("User Type", `${userLabel} Type`)}
                  MenuProps={{ PaperProps: { style: { maxHeight: 200 } } }}
                  onChange={(e) => handleChange("userType", e.target.value)}
                >
                  <MenuItem value={0}>All</MenuItem>
                  {userTypeList.map((u) => (
                    <MenuItem key={u.id} value={u.id}>
                      {u.client_alias}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Grid>
          )}

          {/* DEPT */}
          {show("Department") && (
            <Grid size={{ xs: 12, md: 2, lg: 2 }}>
              <FormControl fullWidth size="small">
                <InputLabel>{lbl("Department", departmentLabel)}</InputLabel>
                <Select
                  value={filters.dept || 0}
                  label={lbl("Department", departmentLabel)}
                  onChange={(e) => handleChange("dept", e.target.value)}
                >
                  <MenuItem value={0}>All</MenuItem>
                  {deptList.map((d) => (
                    <MenuItem key={d.id} value={d.id}>
                      {d.dept_name}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Grid>
          )}

          {/* ZONE */}
          {show("Zone") && (
            <Grid size={{ xs: 12, md: 2, lg: 2 }}>
              <FormControl fullWidth size="small">
                <InputLabel>{lbl("Zone", zonelabel)}</InputLabel>
                <Select
                  value={filters.zone || 0}
                  label={lbl("Zone", zonelabel)}
                  onChange={(e) => handleChange("zone", e.target.value)}
                  MenuProps={{ PaperProps: { style: { maxHeight: 200 } } }}
                >
                  <MenuItem value={0}>All</MenuItem>
                  {zoneList.map((z) => (
                    <MenuItem key={z.id} value={z.id}>
                      {z.zone_name}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Grid>
          )}

          {/* REGION */}
          {show("Region") && (
            <Grid size={{ xs: 12, md: 2, lg: 2 }}>
              <FormControl fullWidth size="small">
                <InputLabel>{lbl("Region", regLabel)}</InputLabel>
                <Select
                  value={filters.region || 0}
                  label={lbl("Region", regLabel)}
                  onChange={(e) => handleChange("region", e.target.value)}
                  MenuProps={{ PaperProps: { style: { maxHeight: 200 } } }}
                >
                  <MenuItem value={0}>All</MenuItem>
                  {regionList.map((r) => (
                    <MenuItem key={r.id} value={r.id}>
                      {r.reg_name}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Grid>
          )}

          {/* AREA */}
          {show("Area") && (
            <Grid size={{ xs: 12, md: 2, lg: 2 }}>
              <FormControl fullWidth size="small">
                <InputLabel>{lbl("Area", areaLabel)}</InputLabel>
                <Select
                  value={filters.area || 0}
                  label={lbl("Area", areaLabel)}
                  onChange={(e) => handleChange("area", e.target.value)}
                  MenuProps={{ PaperProps: { style: { maxHeight: 200 } } }}
                >
                  <MenuItem value={0}>All</MenuItem>
                  {areaList.map((a) => (
                    <MenuItem key={a.id} value={a.id}>
                      {a.area_name}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Grid>
          )}

          {/* TERRITORY */}
          {show("Territory") && (
            <Grid size={{ xs: 12, md: 2, lg: 2 }}>
              <FormControl fullWidth size="small">
                <InputLabel>{lbl("Territory", territoryLabel)}</InputLabel>
                <Select
                  value={filters.territory || 0}
                  label={lbl("Territory", territoryLabel)}
                  onChange={(e) => handleChange("territory", e.target.value)}
                  MenuProps={{ PaperProps: { style: { maxHeight: 200 } } }}
                >
                  <MenuItem value={0}>All</MenuItem>
                  {terList.map((t) => (
                    <MenuItem key={t.id} value={t.id}>
                      {t.ter_name}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Grid>
          )}

          {/* LOAD BUTTON */}
          <Grid size={{ xs: 12, md: 1, lg: 1 }}>
            <Button fullWidth variant="contained" onClick={handleLoad}>
              Load
            </Button>
          </Grid>

          {[0, 1, 2].includes(Number(accStat)) && (
            <Grid size={{ xs: 12, md: 1, lg: 1 }}>
              <Button
                fullWidth
                variant="contained"
                onClick={handleAddNew}
                sx={{ whiteSpace: "nowrap" }}
              >
                Add New
              </Button>
            </Grid>
          )}

          <Grid size={{ xs: 12, md: 1, lg: 1 }}>
            <Button
              fullWidth
              variant="contained"
              color="warning"
              onClick={handleExcel}
            >
              Excel
            </Button>
          </Grid>
        </Grid>

        {/* TABLE */}
        <Box>
          <DataTable
            sx={{
              background: "#fff",
              borderRadius: "10px",
              boxShadow:
                "0 1px 3px rgba(0,0,0,0.07), 0 4px 12px rgba(0,0,0,0.04)",
            }}
            data={tableData}
            columns={columns}
            title="Users List"
            loading={tableLoading}
          />
        </Box>
        <Dialog
          open={userDialog}
          maxWidth={false}
          PaperProps={{
            sx: {
              width: { lg: "1200px", md: "1200px", sm: "80%", xs: "95%" },
              position: "absolute",
              top: 5,
            },
          }}
        >
          <DialogContent>
            <Box sx={{ position: "absolute", top: 0, right: 5 }}>
              <IconButton onClick={() => setUserDialog(false)}>
                <CloseIcon />
              </IconButton>
            </Box>
            <Grid container>
              <Grid size={{ xs: 12, sm: 6, lg: 3 }}>
                <img
                  src={previewImage}
                  alt="profile"
                  style={{
                    width: "200px",
                    height: "200px",
                    borderRadius: "5px",
                    objectFit: "cover",
                    marginBottom: "10px",
                    border: "1px solid #026cb6",
                  }}
                />
              </Grid>

              <Grid size={{ xs: 12, sm: 6 }}>
                <Box sx={{ display: "flex", flexDirection: "column", gap: 1 }}>
                  {show("First Name") && (
                    <Typography
                      sx={{
                        fontWeight: 600,
                        fontSize: "24px",
                        textTransform: "uppercase",
                      }}
                    >
                      {`${d0?.first_name || ""} ${d0?.last_name || ""}`.trim()}
                    </Typography>
                  )}

                  {headerLine1 && (
                    <Typography sx={{ fontSize: "16px" }}>
                      {headerLine1}
                    </Typography>
                  )}

                  {headerLine2 && (
                    <Typography sx={{ fontSize: "16px" }}>
                      {headerLine2}
                    </Typography>
                  )}

                  {headerLine3 && (
                    <Typography sx={{ fontSize: "16px", whiteSpace: "pre" }}>
                      {headerLine3}
                    </Typography>
                  )}
                </Box>
              </Grid>
            </Grid>

            <Box sx={{ mt: 3 }}>
              <Grid container>
                <Grid size={{ xs: 12, lg: 6 }}>
                  <table width="100%" style={{ borderCollapse: "collapse" }}>
                    <tbody>
                      {show("App Access") && (
                        <tr
                          style={{
                            fontSize: "16px",
                            borderTop: "1px solid #c7c7c7",
                          }}
                        >
                          <td
                            className="tdstyle"
                            style={{ padding: "7px 8px" }}
                          >
                            <span style={{ fontWeight: 600 }}>
                              {lbl("App Access", "App Login")}
                            </span>
                          </td>
                          <td
                            className="tdstyle"
                            style={{ padding: "7px 8px" }}
                          >
                            <label>Yes:</label>{" "}
                            <input
                              type="radio"
                              value="0"
                              checked={d0?.app_stat === 1}
                              readOnly
                            />
                          </td>
                          <td
                            className="tdstyle"
                            style={{ padding: "7px 8px" }}
                          >
                            <label style={{ paddingLeft: "20px" }}>No:</label>{" "}
                            <input
                              type="radio"
                              value="1"
                              checked={d0?.app_stat === 0}
                              readOnly
                            />
                          </td>
                          <td
                            className="tdstyle"
                            style={{ padding: "7px 8px" }}
                          ></td>
                        </tr>
                      )}

                      {show("App Configured Status") && (
                        <tr
                          style={{
                            fontSize: "16px",
                            borderTop: "1px solid #c7c7c7",
                          }}
                        >
                          <td
                            className="tdstyle"
                            style={{ padding: "8px 8px" }}
                          >
                            <span style={{ fontWeight: 600 }}>
                              {lbl("App Configured Status", "App Configured")}
                            </span>
                          </td>
                          <td
                            className="tdstyle"
                            style={{ padding: "7px 8px" }}
                          >
                            {d0?.app_stat === 1 ? (
                              <FaThumbsUp size={25} color="#3c8dbc" />
                            ) : (
                              <FaThumbsDown size={25} color="#3c8dbc" />
                            )}
                          </td>
                          <td
                            colSpan={2}
                            className="tdstyle"
                            style={{ padding: "7px 8px" }}
                          >
                            {show("Mobile App Version") &&
                              `${lbl("Mobile App Version", "App Version")}: ${d0?.app_version || ""}`}
                          </td>
                        </tr>
                      )}

                      {showOtpRow && (
                        <tr
                          style={{
                            fontSize: "16px",
                            borderTop: "1px solid #c7c7c7",
                          }}
                        >
                          {show("App OTP") && (
                            <>
                              <td
                                className="tdstyle"
                                style={{ padding: "7px 8px" }}
                              >
                                <span style={{ fontWeight: 600 }}>
                                  {lbl("App OTP", "OTP")}:
                                </span>
                              </td>
                              <td
                                className="tdstyle"
                                style={{ padding: "7px 8px" }}
                              >
                                {d0?.app_otp}
                              </td>
                            </>
                          )}
                          {show("Auth Key") && (
                            <>
                              <td
                                className="tdstyle"
                                style={{ padding: "7px 8px" }}
                              >
                                <span style={{ fontWeight: 600 }}>
                                  {lbl("Auth Key", "Auth Key")}:
                                </span>
                              </td>
                              <td
                                className="tdstyle"
                                style={{ padding: "7px 8px" }}
                              >
                                {d0?.auth_key}
                              </td>
                            </>
                          )}
                        </tr>
                      )}

                      {show("Last App Login") && (
                        <tr
                          style={{
                            fontSize: "16px",
                            borderTop: "1px solid #c7c7c7",
                          }}
                        >
                          <td
                            className="tdstyle"
                            style={{ padding: "7px 8px" }}
                          >
                            <span style={{ fontWeight: 600 }}>
                              {lbl("Last App Login", "Last App Login")}:
                            </span>
                          </td>
                          <td
                            colSpan={3}
                            className="tdstyle"
                            style={{ padding: "7px 8px" }}
                          >
                            {d0?.last_app_login &&
                            !dayjs(d0?.last_app_login).isSame(
                              "1900-01-01",
                              "day",
                            )
                              ? dayjs(d0?.last_app_login).format(
                                  "DD MMM YYYY hh:mm a",
                                )
                              : ""}
                          </td>
                        </tr>
                      )}

                      {show("Last Web Login") && (
                        <tr
                          style={{
                            fontSize: "16px",
                            borderTop: "1px solid #c7c7c7",
                          }}
                        >
                          <td
                            className="tdstyle"
                            style={{ padding: "7px 8px" }}
                          >
                            <span style={{ fontWeight: 600 }}>
                              {lbl("Last Web Login", "Last Web Login")}:
                            </span>
                          </td>
                          <td
                            colSpan={3}
                            className="tdstyle"
                            style={{ padding: "7px 8px" }}
                          >
                            {d0?.last_web_login &&
                            !dayjs(d0?.last_web_login).isSame(
                              "1900-01-01",
                              "day",
                            )
                              ? dayjs(d0?.last_web_login).format(
                                  "DD MMM YYYY hh:mm a",
                                )
                              : ""}
                          </td>
                        </tr>
                      )}

                      {d0?.app_stat === 1 && show("Logout from the App") && (
                        <tr
                          style={{
                            fontSize: "16px",
                            borderTop: "1px solid #c7c7c7",
                          }}
                        >
                          <td
                            colSpan={4}
                            align="center"
                            className="tdstyle"
                            style={{ padding: "7px 8px" }}
                          >
                            <Button
                              variant="contained"
                              color="error"
                              sx={{ mt: 1 }}
                              onClick={showLogoutConfirmation}
                            >
                              {lbl(
                                "Logout from the App",
                                "Logout from the App",
                              )}
                            </Button>
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </Grid>
                <Grid size={{ xs: 12, lg: 6 }}>
                  <FormControl
                    sx={{ ml: { md: 10, xs: 0 }, mt: { xs: 3, md: 0 } }}
                  >
                    <InputLabel id="status">Status</InputLabel>
                    <Select
                      sx={{ width: 200 }}
                      size="small"
                      labelId="status"
                      label="status"
                      onChange={(e) => setDialogActiveStat(e.target.value)}
                      value={dialogActiveStat}
                    >
                      <MenuItem value={0}>Active</MenuItem>
                      <MenuItem value={1}>In Active</MenuItem>
                    </Select>
                  </FormControl>
                  {Number(dialogActiveStat) === 1 && (
                    <Box sx={{ display: "flex", flexDirection: "column" }}>
                      {show("Date Of Relieving") && (
                        <FormControl
                          sx={{ ml: { md: 10, xs: 0 }, mt: { xs: 3, md: 2 } }}
                        >
                          <LocalizationProvider dateAdapter={AdapterDayjs}>
                            <DatePicker
                              label={lbl(
                                "Date Of Relieving",
                                "Date Of Relieving",
                              )}
                              format="DD MMM YYYY"
                              maxDate={dayjs()}
                              value={
                                relievingDate ? dayjs(relievingDate) : null
                              }
                              defaultCalendarMonth={dayjs()}
                              placeholder={`Select ${lbl("Date Of Relieving", "Date of Relieving")}`}
                              onChange={(newValue) => {
                                setRelievingDate(
                                  newValue ? newValue.format("YYYY-MM-DD") : "",
                                );
                              }}
                              slotProps={{
                                textField: {
                                  size: "small",
                                  required: req("Date Of Relieving"),
                                  sx: { width: 200 },
                                  error: Boolean(
                                    deactivateErrors.relievingDate,
                                  ),
                                  helperText: deactivateErrors.relievingDate,
                                },
                              }}
                            />
                          </LocalizationProvider>
                        </FormControl>
                      )}
                      {show("Deactivation Type") && (
                        <FormControl
                          required={req("Deactivation Type")}
                          sx={{ ml: { md: 10, xs: 0 }, mt: { xs: 3, md: 2 } }}
                        >
                          <InputLabel id="deact">
                            {lbl("Deactivation Type", "Deactivation Type")}
                          </InputLabel>
                          <Select
                            label={lbl(
                              "Deactivation Type",
                              "Deactivation Type",
                            )}
                            labelId="deact"
                            size="small"
                            sx={{ width: 200 }}
                            value={deactivateType}
                            onChange={(e) => setDeactivateType(e.target.value)}
                            error={Boolean(deactivateErrors.deactivateType)}
                          >
                            <MenuItem value={1}>Resigned</MenuItem>
                            <MenuItem value={2}>Terminated</MenuItem>
                            <MenuItem value={3}>Absconded</MenuItem>
                          </Select>
                          {deactivateErrors.deactivateType && (
                            <Typography
                              sx={{ color: "#d32f2f", fontSize: "12px", ml: 1 }}
                            >
                              {deactivateErrors.deactivateType}
                            </Typography>
                          )}
                        </FormControl>
                      )}
                      {show("Remarks") && (
                        <FormControl
                          sx={{ ml: { md: 10, xs: 0 }, mt: { xs: 3, md: 2 } }}
                        >
                          <TextField
                            multiline
                            placeholder={`Enter ${lbl("Remarks", "Remarks")}`}
                            required={req("Remarks")}
                            size="small"
                            value={deactivateRemarks}
                            onChange={(e) => {
                              const onlyText = e.target.value.replace(
                                /^\s+/,
                                "",
                              );
                              setDeactivateRemarks(onlyText);
                            }}
                            error={Boolean(deactivateErrors.deactivateRemarks)}
                            helperText={deactivateErrors.deactivateRemarks}
                            sx={{
                              width: 200,
                              "& .MuiInputBase-root": {},
                              "& textarea": {
                                resize: "both",
                                overflow: "auto",
                              },
                            }}
                          />
                        </FormControl>
                      )}
                      {Number(currentAccStat) !== 1 &&
                        [0, 2].includes(Number(accStat)) &&
                        Number(sesUserId) !== Number(d0?.id) && (
                          <Box
                            sx={{ ml: { md: 10, xs: 0 }, mt: { xs: 3, md: 2 } }}
                          >
                            <Button
                              sx={{ width: "15rem" }}
                              variant="contained"
                              color="error"
                              onClick={handleDeactivateClick}
                            >
                              Deactivate User
                            </Button>
                          </Box>
                        )}
                    </Box>
                  )}
                </Grid>
              </Grid>
            </Box>
          </DialogContent>
          <DialogActions>
            <Button
              variant="contained"
              onClick={() => setUserDialog(false)}
              color="warning"
            >
              Close
            </Button>
          </DialogActions>
        </Dialog>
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
      </Box>
    </Layout>
  );
}

export default UserList;
