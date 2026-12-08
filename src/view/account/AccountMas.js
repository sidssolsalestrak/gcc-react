import React, { useState, useEffect, useMemo } from "react";
import Layout from "../../layout";
import { useParams, useNavigate, useLocation } from "react-router-dom";
import { decode } from "../../utils/common";
import "../../assets/css/accountMas.css";
import {
  Box,
  Grid,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Autocomplete,
  TextField,
} from "@mui/material";
import api from "../../services/api";
import DataTable from "../../../src/utils/dataTable";
import { FaEdit, FaTrash } from "react-icons/fa";
import useToast from "../../utils/useToast";
import { FaThumbsUp, FaThumbsDown } from "react-icons/fa";
import { getUserFromToken } from "../../utils/getUserFromToken";
import ConfirmationDialog from "../../utils/confirmDialog";
import { Dialog, DialogTitle, DialogContent } from "@mui/material";
import { LinearProgress } from "@mui/material";
import dayjs from "dayjs";
import "../../assets/css/accountMas.css";
import { getMasterPanel } from "../../services/masterPanelService";
import usePageTitle from "../../services/usePageTitle";

function AccountMas() {
  const user = getUserFromToken();
  const location = useLocation();
  const loggedInUserId = user?.user_id;
  const loggedInUserType = Number(user?.user_type);

  // CHANGE: session user type 12 can load the list without selecting
  // a zone or a user (0 = "All"). This flag is used in fetchUsers,
  // handleLoad, handleLoadDataFromParams, the Zone dropdown and the
  // User autocomplete.
  const isZoneOptional = loggedInUserType === 12;

  const params = useParams();
  const navigate = useNavigate();
  const toast = useToast();

  // Labels coming from the master panel (e.g. ACCM, USER, ZONE, PCLS)
  const [masterPanel, setMasterPanel] = useState({});

  useEffect(() => {
    const loadMasterPanel = async () => {
      const data = await getMasterPanel();
      setMasterPanel(data);
    };
    loadMasterPanel();
  }, []);

  // Decode all URL params once, re-computed only when params change
  const decodedParams = useMemo(
    () => ({
      reqType: decode(params.reqType),
      zone: decode(params.zone),
      user: decode(params.user),
      userType: decode(params.userType),
      cusReq: decode(params.cusReq),
      beatId: decode(params.beatId),
      login_id: decode(params.login_id),
    }),
    [params],
  );
  console.log("decodedParams:", decodedParams);

  // Account status (decides who can approve / edit / delete)
  const [accStat, setAccStat] = useState(null);

  // If opened from the app with a login_id and no session token yet,
  // generate a token and reload the page
  useEffect(() => {
    const generateToken = async () => {
      if (!decodedParams.login_id) return;

      const existingToken = localStorage.getItem("session-token");
      if (existingToken) return;

      try {
        const res = await api.post("/generateTokenFromLoginId", {
          login_id: decodedParams.login_id,
        });

        if (res.data.success && res.data.token) {
          localStorage.setItem("session-token", res.data.token);
          window.location.reload();
        }
      } catch (err) {
        console.error("Token generation failed", err);
      }
    };

    generateToken();
  }, [decodedParams.login_id]);

  const title =
    decodedParams.cusReq == 2
      ? "Approval List"
      : `${masterPanel["ACCM"] || "Account"} Masters`;
  const [zoneData, setZoneData] = useState([]);
  const [selectedZone, setSelectedZone] = useState(0);
  usePageTitle(title);

  const [userType, setUserType] = useState([]);
  const [selectedUserType, setSelectedUserType] = useState(0);

  const [userData, setUserData] = useState([]);
  const [selectedUser, setSelectedUser] = useState(0);

  // 1 = All Current Customers, 2 = Requests
  const [cusReq, setCusReq] = useState(decodedParams.cusReq || 1);
  const [reqType, setReqType] = useState(0);

  const [tableData, setTableData] = useState([]);
  const [loadingTable, setLoadingTable] = useState(false);

  // Delete confirmation state
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [selectedRow, setSelectedRow] = useState(null);
  const [loadingDelete, setLoadingDelete] = useState(false);

  // Submit (approve/reject) confirmation state
  const [submitConfirmOpen, setSubmitConfirmOpen] = useState(false);
  const [submitLoading, setSubmitLoading] = useState(false);
  const [submitMessage, setSubmitMessage] = useState(
    "Are you sure you want to Approve requests?",
  );

  // Customer logs dialog state
  const [logOpen, setLogOpen] = useState(false);
  const [logData, setLogData] = useState([]);
  const [logLoading, setLogLoading] = useState(false);
  const [cusName, setCusName] = useState("");

  // Per-row approval state: { [rowId]: 0 (none) | 1 (approve) | 2 (reject) }
  const [approvalState, setApprovalState] = useState({});

  // Resolve the account status for the current menu (customers / requests)
  useEffect(() => {
    const resolveAccStat = async () => {
      try {
        console.log("cus req passes in AccStat", cusReq);
        const res = await api.post("/getAccStat", {
          menu_url:
            Number(decodedParams.cusReq) === 1
              ? "customers/AllDoctors/NA==/MA==/MA==/MA==/MQ=="
              : Number(decodedParams.cusReq) === 2
              ? "customers/AllDoctors/NA==/MA==/MA==/MA==/Mg=="
              : "customers/AllDoctors/NA==/MA==/MA==/MA==/MQ==",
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
  }, [cusReq]);

  // Load zone dropdown data
  const fetchZoneData = async () => {
    try {
      const response = await api.post("/getZoneData", { zoneId: 0 });
      setZoneData(response.data.data || []);
    } catch (error) {
      console.error("Error fetching zone data:", error);
    }
  };

  // Load user type dropdown data
  const fetchUserType = async () => {
    try {
      const response = await api.post("/getAccountuserType");
      setUserType(response.data.data || []);
    } catch (error) {
      console.error("Error fetching user type:", error);
    }
  };

  // Load the user dropdown data
  const fetchUsers = async ({ trigger_type = 0 } = {}) => {
    // CHANGE: for user type 12, do not stop when no zone is selected.
    // Other users still need a zone before the user list is fetched.
    if (!isZoneOptional && cusReq == 1 && (!selectedZone || selectedZone == 0)) {
      setUserData([]);
      return;
    }

    try {
      const res = await api.post("/getrenderUserNew", {
        zoneId: selectedZone, // 0 means "all zones" for user type 12
        cus_req: cusReq,
        req_type: reqType,
        user_type: selectedUserType,
        trigger_type,
      });
      setUserData(res.data.data || []);
    } catch (err) {
      console.error(err);
    }
  };

  // Validate the filters and navigate to the URL that loads the list
  const handleLoad = (newSelectedUser = null) => {
    // Use the freshly picked user (from the Autocomplete) if given,
    // otherwise fall back to the state value
    const effectiveSelectedUser =
      newSelectedUser === 0 || newSelectedUser === "" || typeof newSelectedUser === "number"
        ? newSelectedUser
        : selectedUser;

    const val2 = selectedZone;
    const val3 = effectiveSelectedUser;
    const val4 = selectedUserType;
    const val5 = cusReq;
    let val = 0;

    if (val5 == 2) {
      val = reqType;
    } else if (val5 == 1) {
      // CHANGE: type 12 does not need to select a zone or a user
      // (0 = "All"). Other users must select both.
      if (!isZoneOptional && !val2) {
        toast.error(`Please select ${masterPanel["ZONE"] || "Zone"}!`);
        return;
      }
      if (!isZoneOptional && !val3) {
        toast.error(`Please select ${masterPanel["USER"] || "User"}!`);
        return;
      }
    }

    const encode = (val) => btoa(val || 0);

    navigate(
      `/customers/AllDoctors/${encode(val)}/${encode(val2)}/${encode(val3)}/${encode(val4)}/${encode(val5)}`,
    );
  };

  // Small coloured badge style used in the status column
  const badge = (color) => ({
    backgroundColor: color,
    color: "#fff",
    padding: "4px 8px",
    borderRadius: "4px",
    fontSize: "12px",
  });

  // Decides whether the logged-in user can approve/reject a given row
  const isRowActionAllowed = (row) => {
    const isManagerLevelApprover =
      row.am_user_id == loggedInUserId ||
      row.zbm_user_id == loggedInUserId ||
      row.rsm_user_id == loggedInUserId ||
      row.sh_user_id == loggedInUserId;

    const isAdminFinalApprover = loggedInUserType == 2 || loggedInUserType == 3;
    const isFinalApprover = isAdminFinalApprover || isManagerLevelApprover;

    if (Number(accStat) === 2) {
      if (isManagerLevelApprover && isAdminFinalApprover) {
        return true;
      }
      return isManagerLevelApprover && row.mgr_approved_stat == 0;
    }

    if (Number(accStat) === 0) {
      return isManagerLevelApprover || isFinalApprover;
    }

    return false;
  };

  // Initial dropdown data load
  useEffect(() => {
    fetchZoneData();
    fetchUserType();
    fetchUsers();
  }, []);

  // When the customers/requests mode in the URL changes, reset local state
  useEffect(() => {
    console.log("cusReq changes run");
    const newCusReq = decodedParams.cusReq || 1;
    setCusReq(newCusReq);
    setReqType(newCusReq === 2 ? (Number(decodedParams.reqType) || 0) : 0);
    setApprovalState({});
    setSelectedUser(Number(decodedParams.user) || 0);
    setTableData([]);
  }, [decodedParams.cusReq]);

  // Sync the selected zone with the URL param
  useEffect(() => {
    const zoneVal = Number(decodedParams.zone);

    if (zoneVal === 0) {
      setSelectedZone(0);
    } else if (zoneData.length > 0) {
      const exists = zoneData.some((r) => r.id === zoneVal);
      if (exists) {
        setSelectedZone(zoneVal);
      }
    }
  }, [zoneData, decodedParams.zone]);

  // Sync the selected user type with the URL param
  useEffect(() => {
    if (userType.length && decodedParams.userType) {
      const id = Number(decodedParams.userType);
      if (userType.some((u) => u.id === id)) {
        setSelectedUserType(id);
      }
    }
  }, [userType, decodedParams.userType]);

  // Sync the selected user with the URL param
  useEffect(() => {
    if (decodedParams.user) {
      setSelectedUser(Number(decodedParams.user));
    }
  }, [decodedParams.user]);

  // Main table columns
  const columns = [
    {
      field: "sl",
      headerName: "SL",
      renderCell: ({ row }) => row.sl,
      width: 10,
    },

    {
      field: "user",
      headerName: (masterPanel["USER"] || "User").toUpperCase(),
      renderCell: ({ row }) => {
        return (
          <div>
            <div style={{ color: "#666" }}>{row.req_full_name}</div>
            <div style={{ fontSize: "12px" }}>
              {row.usertype} | {row.reg_name}
            </div>
          </div>
        );
      },
      width: 175,
    },

    {
      field: "display_name_web",
      headerName: `${masterPanel["ACCM"] || "Account"} Details`,
      width: 300,
      renderCell: ({ row }) => {
        const name = row.full_name;
        const type = row.cus_type_id == 1 ? "HCP" : "Retailer";

        // Clicking the details opens the customer: view mode for requests,
        // view mode (1) for the normal list
        const handleClick = () => {
          if (![0, 2, 1].includes(Number(accStat))) return;

          if (decodedParams.cusReq == 2) {
            navigate(`/customers/editDoctor/${btoa(row.id)}/${btoa(3)}/${btoa(row.request_type)}`);
          } else {
            navigate(`/customers/editDoctor/${btoa(row.id)}/${btoa(1)}/${btoa(0)}`);
          }
        };
        return (
          <Box
            onClick={() => handleClick()}
            sx={{
              display: "grid",
              gridTemplateColumns: "36px 1fr",
              columnGap: "10px",
              alignItems: "center",
              cursor: "pointer",
              "& p": { margin: 0, lineHeight: 1.4 },
              "& [data-role='avatar']": {
                gridRow: "1 / span 2",
                width: 28,
                height: 28,
                borderRadius: "50%",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: 12,
                fontWeight: 700,
              },
            }}
            dangerouslySetInnerHTML={{ __html: row.display_name_web || "" }}
          />
        );
      },
    },

    {
      // Request type badge (approval list) or Active/Inactive badge (customer list)
      field: "status",
      headerName: decodedParams.cusReq == 2 ? "REQUEST TYPE" : "STATUS",
      renderCell: ({ row }) => {
        if (decodedParams.cusReq == 2) {
          if (row.request_type == 1)
            return <span style={badge("#8bc34a")}>Add +</span>;
          if (row.request_type == 2)
            return <span style={badge("#ffc107")}>Update !</span>;
          if (row.request_type == 3)
            return <span style={badge("#e84e40")}>Delete !</span>;
          return <span style={badge("#90a4ae")}>----</span>;
        } else {
          return row.del_flag == 0 ? (
            <span style={badge("#4bdb5c")}>Active</span>
          ) : (
            <span style={badge("#e84e40")}>Inactive</span>
          );
        }
      },
      width: 65,
    },

    // Remark column (approval list only)
    ...(decodedParams.cusReq == 2
      ? [
          {
            field: "remark",
            headerName: "REMARK",
            renderCell: ({ row }) => {
              if (decodedParams.cusReq != 2) return "";

              const remarkMap = {
                1: "New",
                2: row.remark || "",
                3: "",
              };

              return remarkMap[row.request_type] ?? "";
            },
            width: 150,
          },
        ]
      : []),

    // Update column (approval list only)
    ...(decodedParams.cusReq == 2
      ? [
          {
            field: "update",
            headerName: "UPDATE",
            renderCell: ({ row }) => (
              <span style={{ color: "red" }}>{row.upd_data || "-"}</span>
            ),
            width: 150,
          },
        ]
      : []),

    // Manager approval status (approval list only)
    ...(decodedParams.cusReq == 2
      ? [
          {
            field: "manager_status",
            headerName: "",
            renderCell: ({ row }) => {
              if (row.mgr_approve_user > 0) {
                return (
                  <span>
                    {row.mgr_full_name} Approved.
                    <br />
                    Admin Approval Pending
                  </span>
                );
              } else {
                return <span>Manager Approval Pending.</span>;
              }
            },
            width: 200,
          },
        ]
      : []),

    // Approve button (approval list, only when acc_stat is 0 or 2)
    ...(decodedParams.cusReq == 2 && [0, 2].includes(Number(accStat))
      ? [
          {
            field: "approve",
            headerName: "APPROVE",
            renderCell: ({ row }) => {
              const state = approvalState[row.id] || 0;

              if (!isRowActionAllowed(row)) return <span>-</span>;

              return (
                <span
                  style={{
                    fontSize: "20px",
                    color: state === 1 ? "#0bd00b" : "#a5a0a0",
                    cursor: "pointer",
                  }}
                  onClick={() => handleApprove(row)}
                >
                  <FaThumbsUp />
                </span>
              );
            },
            width: 100,
          },
        ]
      : []),

    // Reject button (approval list, only when acc_stat is 0 or 2)
    ...(decodedParams.cusReq == 2 && [0, 2].includes(Number(accStat))
      ? [
          {
            field: "reject",
            headerName: "REJECT",
            renderCell: ({ row }) => {
              const state = approvalState[row.id] || 0;

              if (!isRowActionAllowed(row)) return <span>-</span>;

              return (
                <span
                  style={{
                    fontSize: "20px",
                    color: state === 2 ? "red" : "#a5a0a0",
                    cursor: "pointer",
                  }}
                  onClick={() => handleReject(row)}
                >
                  <FaThumbsDown />
                </span>
              );
            },
            width: 100,
          },
        ]
      : []),

    // Edit button (customer list only)
    ...(decodedParams.cusReq == 1 && [0, 2, 1].includes(Number(accStat))
      ? [
          {
            field: "edit",
            headerName: "UPDATE",
            renderCell: ({ row }) => (
              <div className="editBtn actionBtn">
                <FaEdit
                  style={{ cursor: "pointer" }}
                  onClick={() => handleEdit(row)}
                />
              </div>
            ),
            width: 60,
          },
        ]
      : []),

    // Delete button (customer list only)
    ...(decodedParams.cusReq == 1 && [0, 2, 1].includes(Number(accStat))
      ? [
          {
            field: "delete",
            headerName: "DELETE",
            renderCell: ({ row }) => (
              <div className="dltBtn actionBtn">
                <FaTrash
                  style={{ cursor: "pointer", color: "red" }}
                  onClick={() => handleDelete(row)}
                />
              </div>
            ),
            width: 60,
          },
        ]
      : []),

    // View logs link (customer list only)
    ...(decodedParams.cusReq == 1
      ? [
          {
            field: "logs",
            headerName: "",
            renderCell: ({ row }) => (
              <span
                style={{ cursor: "pointer", color: "#1976d2" }}
                onClick={() => handleViewLogs(row)}
              >
                View Logs
              </span>
            ),
            width: 80,
          },
        ]
      : []),
  ];

  // Open the logs dialog and load the logs for the customer
  const handleViewLogs = async (row) => {
    try {
      setLogLoading(true);
      setLogOpen(true);

      const res = await api.post("/getcustomerlogs", {
        cus_sub_id: row.act_cus_sub_id,
      });

      if (res.data.status === 200 || res.data.status === 400) {
        setLogData(res.data.data || []);
        setCusName(res.data.cus_name || "");
      } else {
        toast.error("Unable to load logs");
      }
    } catch (err) {
      console.error(err);
      toast.error("Unable to load logs");
    } finally {
      setLogLoading(false);
    }
  };

  const handleEdit = (row) => {
    navigate(`/customers/editDoctor/${btoa(row.id)}/${btoa(2)}/${btoa(0)}`);
  };

  const handleViewRequest = (row) => {
    navigate(`/customers/editDoctor/${btoa(row.id)}/${btoa(3)}/${btoa(row.request_type)}`);
  };

  const handleDelete = (row) => {
    setSelectedRow(row);
    setConfirmOpen(true);
  };

  // Reload the table whenever the URL params change
  useEffect(() => {
    handleLoadDataFromParams();
  }, [decodedParams]);

  // Fetch the customers/requests list based on the URL params
  const handleLoadDataFromParams = async () => {
    try {
      const zone = Number(decodedParams.zone) || 0;
      const users = Number(decodedParams.user) || 0;
      const userType = Number(decodedParams.userType) || 0;
      const cus_req = Number(decodedParams.cusReq);
      const req_type = Number(decodedParams.reqType) || 0;
      const beatId = Number(decodedParams.beatId) || 0;

      if (cus_req === 1) {
        // CHANGE: user type 12 can load with no filters (zone = 0 means all).
        // Other users must provide at least one filter.
        if (!isZoneOptional && !(zone || userType || users)) {
          console.log("❌ Skipping API (no filters)");
          setTableData([]);
          return;
        }
      }

      setLoadingTable(true);
      const res = await api.post("/getDoctorsList", {
        users,
        userType,
        cus_req,
        req_type,
        beatId,
        zoneId: zone,
      });

      setTableData(
        (res.data.data || []).map((item, index) => ({
          ...item,
          sl: index + 1,
        })),
      );
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingTable(false);
    }
  };

  // Refresh the user dropdown when the zone changes
  useEffect(() => {
    fetchUsers({ trigger_type: 1 });
  }, [selectedZone]);

  // Refresh the user dropdown when the user type changes
  useEffect(() => {
    if (selectedUserType || selectedUserType === 0) {
      fetchUsers({ trigger_type: 1 });
    }
  }, [selectedUserType]);

  // Refresh the user dropdown when customers/requests mode changes
  useEffect(() => {
    if (cusReq == 1) {
      fetchUsers({ trigger_type: 0 });
    } else {
      fetchUsers({ trigger_type: 1 });
    }
  }, [cusReq]);

  // Send the delete request for the selected row
  const handleConfirmDelete = async () => {
    try {
      setLoadingDelete(true);

      const res = await api.post("/deleteDoctor", {
        id: selectedRow.id,
        sub_id: selectedRow.act_cus_sub_id,
      });

      const data = res.data;

      if (data == 2) {
        toast.warning("Update Request is pending! Waiting for approval");
      } else if (data == 3) {
        toast.warning("Delete Request already pending!");
      } else if (data == 1) {
        toast.success("Delete request generated");
        handleLoad();
      } else {
        toast.error("Something went wrong");
      }
    } catch (err) {
      console.error(err);
      toast.error("Delete failed");
    } finally {
      setLoadingDelete(false);
      setConfirmOpen(false);
    }
  };

  // Columns for the customer logs table
  const logColumns = [
    { field: "sl", headerName: "SI" },

    { field: "req_type", headerName: "TYPE" },

    {
      field: "create_dt",
      headerName: "DATE",
      renderCell: (params) =>
        params.value ? dayjs(params.value).format("DD MMM YYYY h:mm A") : "-",
    },

    { field: "cat_type", headerName: (masterPanel["PCLS"] || "Potentiality Class").toUpperCase() },

    { field: "mobile", headerName: "MOBILE NUMBER" },

    { field: "email", headerName: "EMAIL ID" },

    {
      field: "dob",
      headerName: "DATE OF BIRTH",
      renderCell: (params) => {
        const row = params.row;

        let dob = "-";

        // Hide empty / placeholder dates
        if (row.dob_stat == 0) {
          if (
            row.dob &&
            !["0000-00-00", "1900-01-01", "1970-01-01"].includes(row.dob)
          ) {
            dob = dayjs(row.dob).format("DD MMM YYYY");
          }
        }

        return dob;
      },
    },

    {
      field: "wedding_dt",
      headerName: "WEDDING DATE",
      renderCell: (params) => {
        const row = params.row;

        let doa = "-";

        // Hide empty / placeholder dates
        if (row.wedding_stat == 0) {
          if (
            row.wedding_dt &&
            !["0000-00-00", "1900-01-01", "1970-01-01"].includes(row.wedding_dt)
          ) {
            doa = dayjs(row.wedding_dt).format("DD MMM YYYY");
          }
        }

        return doa;
      },
    },

    {
      field: "upd_data",
      headerName: "UPDATE",
      renderCell: (params) => (
        <span style={{ color: "red" }}>{params.value || ""}</span>
      ),
    },

    {
      field: "status",
      headerName: "STATUS",
      renderCell: (params) => {
        let stat = "Pending Approval";
        let color = "red";

        if (params.row.approved_stat == 1) {
          stat = "Approved";
          color = "green";
        }

        return <span style={{ color, whiteSpace: "nowrap" }}>{stat}</span>;
      },
    },
  ];

  // Add id and serial number to the log rows
  const logRows = logData.map((item, index) => ({
    ...item,
    id: index + 1,
    sl: index + 1,
  }));

  // Toggle approve for one row (1 = approve, 0 = cleared)
  const handleApprove = (row) => {
    setApprovalState((prev) => {
      const current = prev[row.id] || 0;

      return {
        ...prev,
        [row.id]: current === 1 ? 0 : 1,
      };
    });
  };

  // Toggle reject for one row (2 = reject, 0 = cleared)
  const handleReject = (row) => {
    setApprovalState((prev) => {
      const current = prev[row.id] || 0;

      return {
        ...prev,
        [row.id]: current === 2 ? 0 : 2,
      };
    });
  };

  // Validate the selection and open the submit confirmation dialog
  const handleSubmitAllClick = () => {
    let approveRows = [];
    let rejectRows = [];

    tableData.forEach((row) => {
      const state = approvalState[row.id];

      if (state === 1) approveRows.push(row);
      if (state === 2) rejectRows.push(row);
    });

    if (approveRows.length === 0 && rejectRows.length === 0) {
      toast.warning("Please Approve or Reject at least one Request");
      return;
    }

    if (approveRows.length > 0 && rejectRows.length > 0) {
      setSubmitMessage("Are you sure you want to Approve/Reject these requests?");
    } else if (rejectRows.length > 0) {
      setSubmitMessage("Are you sure you want to reject request?");
    } else {
      setSubmitMessage("Are you sure you want to Approve requests?");
    }

    setSubmitConfirmOpen(true);
  };

  // Send the approve / reject requests to the API
  const handleSubmitAll = async () => {
    let approveRows = [];
    let rejectRows = [];

    tableData.forEach((row) => {
      const state = approvalState[row.id];

      if (state === 1) approveRows.push(row);
      if (state === 2) rejectRows.push(row);
    });

    if (approveRows.length === 0 && rejectRows.length === 0) {
      toast.warning("Please Approve or Reject at least one Request");
      setSubmitConfirmOpen(false);
      return;
    }

    setSubmitLoading(true);
    try {
      if (approveRows.length > 0) {
        await api.post("/approveRequestsDoctor", buildPayload(approveRows));
      }

      if (rejectRows.length > 0) {
        await api.post("/rejectRequestsDoctor", buildPayload(rejectRows));
      }

      toast.success("Request Updated successfully");
      handleLoad();
      setApprovalState({});
    } catch (err) {
      console.error(err);
      toast.error("Unable to update, please try again");
    } finally {
      setSubmitLoading(false);
      setSubmitConfirmOpen(false);
    }
  };

  // Toggle approve for all rows the user is allowed to act on
  const handleApproveAll = () => {
    if (!selectedUser || selectedUser == 0) {
      toast.warning(`Please select ${masterPanel["USER"] || "User"} to Approve All`);
      return;
    }

    const eligibleRows = tableData.filter((row) => isRowActionAllowed(row));

    const allApproved = eligibleRows.every(
      (row) => approvalState[row.id] === 1,
    );

    const updates = {};
    eligibleRows.forEach((row) => {
      updates[row.id] = allApproved ? 0 : 1;
    });

    setApprovalState((prev) => ({ ...prev, ...updates }));
  };

  // Toggle reject for all rows the user is allowed to act on
  const handleRejectAll = () => {
    if (!selectedUser || selectedUser == 0) {
      toast.warning(`Please select ${masterPanel["USER"] || "User"} to Reject All`);
      return;
    }

    const eligibleRows = tableData.filter((row) => isRowActionAllowed(row));

    const allRejected = eligibleRows.every(
      (row) => approvalState[row.id] === 2,
    );

    const updates = {};
    eligibleRows.forEach((row) => {
      updates[row.id] = allRejected ? 0 : 2;
    });

    setApprovalState((prev) => ({ ...prev, ...updates }));
  };

  // Build the request body for approve / reject API calls
  const buildPayload = (rows) => {
    return {
      val: reqType,
      val2: selectedZone,
      val3: selectedUser,

      app_type: decodedParams.login_id ? 1 : 0,
      login_id: decodedParams.login_id || 0,

      am_user_id: rows[0]?.am_user_id || 0,
      zbm_user_id: rows[0]?.zbm_user_id || 0,
      rsm_user_id: rows[0]?.rsm_user_id || 0,
      sh_user_id: rows[0]?.sh_user_id || 0,

      rowId: rows.map((r) => r.id),
      // rowReqName: rows.map((r) => r.req_full_name),
      // rowReqEmail: rows.map((r) => r.req_email),
      // rowTerName: rows.map((r) => r.ter_name),
      // rowClassName: rows.map((r) => r.cat_type),
      // cusName: rows.map((r) => r.full_name),
      updUserId: rows.map((r) => r.upd_user),
      appStat: rows.map((r) => r.request_type),
      cus_id: rows.map((r) => r.cus_id),
      act_cus_id: rows.map((r) => r.act_cus_id),
      act_cus_sub_id: rows.map((r) => r.act_cus_sub_id),
    };
  };

  // When opened from the app (login_id present) render without the Layout
  const Wrapper = decodedParams.login_id ? React.Fragment : Layout;
  return (
    <Wrapper
      {...(!decodedParams.login_id && {
        breadcrumb: [
          { label: "Home", path: "/" },
          { label: masterPanel["ACCM"] || "Account", path: location.pathname },
          { label: title },
        ],
      })}
    >
      <Box p={2} display="flex" flexDirection="column" gap={2}>
        <h2>{title}</h2>

        {/* Filter bar */}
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
          {/* User type filter */}
          <Grid size={{ xs: 12, md: 2, lg: 2 }}>
            <FormControl fullWidth size="small">
              <InputLabel id="userType-label">{masterPanel["USER"] || "User"} Type</InputLabel>

              <Select
                labelId="userType-label"
                value={selectedUserType}
                label={`${masterPanel["USER"] || "User"} Type`}
                onChange={(e) => {
                  setSelectedUserType(e.target.value);
                  setSelectedUser(0);
                }}
                MenuProps={{ PaperProps: { style: { maxHeight: 200 } } }}
              >
                <MenuItem value={0}>All</MenuItem>
                {userType.map((item) => (
                  <MenuItem key={item.id} value={item.id}>
                    {item.client_alias}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          </Grid>

          {/* Zone filter */}
          <Grid size={{ xs: 12, md: 2, lg: 2 }}>
            {/* CHANGE: required asterisk only for users who must pick a zone */}
            <FormControl required={!isZoneOptional} fullWidth size="small">
              <InputLabel>{masterPanel["ZONE"] || "Zone"}</InputLabel>
              <Select
                value={selectedZone}
                label={masterPanel["ZONE"] || "Zone"}
                onChange={(e) => {
                  setSelectedZone(e.target.value);
                  setSelectedUser(0);
                }}
                MenuProps={{ PaperProps: { style: { maxHeight: 200 } } }}
              >
                {/* CHANGE: show "All" instead of "Select" when zone is optional */}
                <MenuItem value={0}>{isZoneOptional ? "All" : "Select"}</MenuItem>
                {zoneData.map((r) => (
                  <MenuItem key={r.id} value={r.id}>
                    {r.zone_name}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          </Grid>

          {/* User filter (selecting a user triggers the load) */}
          <Grid size={{ xs: 12, md: 2 }}>
            <FormControl fullWidth size="small">
              <Autocomplete
                size="small"
                options={[{ user_id: 0, user_name: "All" }, ...userData]}
                slotProps={{ listbox: { style: { maxHeight: 200 } } }}
                getOptionLabel={(option) => {
                  if (option.user_id === 0) return "All";
                  return `${option.user_name}${cusReq == 2 && option.count ? ` (${option.count})` : ""}`;
                }}
                isOptionEqualToValue={(option, value) => option.user_id === value.user_id}
                renderOption={(props, option) => {
                  const { key, ...rest } = props;
                  if (option.user_id === 0) {
                    return (
                      <li {...rest} key={0}>
                        All
                      </li>
                    );
                  }

                  return (
                    <li {...rest} key={option.user_id}>
                      {option.user_name}
                      {cusReq == 2 && option.count ? ` (${option.count})` : ""}
                    </li>
                  );
                }}
                value={
                  userData.find((u) => Number(u.user_id) === Number(selectedUser)) ||
                  (selectedUser === 0 ? { user_id: 0, user_name: "All" } : null)
                }
                onChange={(e, newValue) => {
                  const userId = newValue ? newValue.user_id : "";
                  setSelectedUser(userId);
                  handleLoad(userId);
                }}
                renderInput={(params) => (
                  <TextField
                    {...params}
                    placeholder={`Select ${masterPanel["USER"] || "User"}`}
                    variant="outlined"
                    label={masterPanel["USER"] || "User"}
                    // CHANGE: required asterisk only for users who must pick a user
                    required={!isZoneOptional}
                  />
                )}
              />
            </FormControl>
          </Grid>

          {/* Customers / Requests switch */}
          <Grid size={{ xs: 12, md: 2 }}>
            <FormControl fullWidth size="small">
              <InputLabel id="cusReq-label">Customers / Requests</InputLabel>

              <Select
                labelId="cusReq-label"
                value={cusReq}
                label="Customers / Requests"
                onChange={(e) => setCusReq(e.target.value)}
              >
                <MenuItem value={1}>All Current Customers</MenuItem>
                <MenuItem value={2}>Requests</MenuItem>
              </Select>
            </FormControl>
          </Grid>

          {/* Request type filter (only visible in Requests mode) */}
          <Grid
            size={{ xs: 12, md: 2 }}
            style={{ display: cusReq == 2 ? "block" : "none" }}
          >
            <FormControl fullWidth size="small">
              <InputLabel id="reqType-label">Request Type</InputLabel>

              <Select
                labelId="reqType-label"
                value={reqType}
                label="Request Type"
                onChange={(e) => setReqType(e.target.value)}
              >
                {/* Selected user type (from URL) 1 or 2 uses 4 for "All" */}
                {decodedParams.userType == 1 || decodedParams.userType == 2 ? (
                  <MenuItem value={4}>All</MenuItem>
                ) : (
                  <MenuItem value={0}>All</MenuItem>
                )}

                <MenuItem value={1}>Add New</MenuItem>
                <MenuItem value={2}>Update</MenuItem>
                <MenuItem value={3}>Delete</MenuItem>
              </Select>
            </FormControl>
          </Grid>

          {/* Load button */}
          <Grid size={{ xs: 12, md: 2 }}>
            <Box>
              <button
                onClick={() => handleLoad()}
                style={{
                  padding: "6px 16px",
                  background: "#1976d2",
                  color: "#fff",
                  border: "none",
                  borderRadius: "4px",
                  cursor: "pointer",
                }}
              >
                Load
              </button>
            </Box>
          </Grid>
        </Grid>

        {/* Table container */}
        <Box
          sx={{
            backgroundColor: "#fff",
            borderRadius: "10px",
            boxShadow: "0 1px 3px rgba(0,0,0,0.07), 0 4px 12px rgba(0,0,0,0.04)",
          }}
        >
          <Box
            sx={{
              backgroundColor: "#fff",
              borderRadius: "10px",
              boxShadow: "0 1px 3px rgba(0,0,0,0.07), 0 4px 12px rgba(0,0,0,0.04)",
            }}
          >
            {/* Approve All / Reject All (approval list only) */}
            {decodedParams.cusReq == 2 &&
              [0, 2].includes(Number(accStat)) &&
              tableData.some((row) => isRowActionAllowed(row)) && (
                <Box display="flex" justifyContent="flex-end" gap={3} px={4} pt={2}>
                  <span
                    onClick={handleApproveAll}
                    style={{
                      fontSize: "15px",
                      color: tableData
                        .filter((row) => isRowActionAllowed(row))
                        .every((row) => approvalState[row.id] === 1)
                        ? "#0bd00b"
                        : "#a5a0a0",
                      cursor: "pointer",
                      display: "flex",
                      alignItems: "center",
                      gap: "6px",
                    }}
                  >
                    Approve All <FaThumbsUp size={19} style={{ marginBottom: "8px" }} />
                  </span>

                  <span
                    onClick={handleRejectAll}
                    style={{
                      fontSize: "15px",
                      color: tableData
                        .filter((row) => isRowActionAllowed(row))
                        .every((row) => approvalState[row.id] === 2)
                        ? "red"
                        : "#a5a0a0",
                      cursor: "pointer",
                      display: "flex",
                      alignItems: "center",
                      gap: "6px",
                    }}
                  >
                    Reject All <FaThumbsDown size={19} style={{ marginTop: "6px" }} />
                  </span>
                </Box>
              )}

            <DataTable
              data={tableData}
              columns={columns}
              loading={loadingTable}
              title="Customers List"
            />
          </Box>
        </Box>

        {/* Submit button (approval list only) */}
        {decodedParams.cusReq == 2 &&
          [0, 2].includes(Number(accStat)) &&
          tableData.some((row) => isRowActionAllowed(row)) && (
            <Box display="flex" justifyContent="center">
              <button
                onClick={handleSubmitAllClick}
                style={{
                  padding: "8px 20px",
                  background: "#17a2b8",
                  color: "#fff",
                  border: "none",
                  borderRadius: "4px",
                  cursor: "pointer",
                }}
              >
                Submit
              </button>
            </Box>
          )}

        {/* Delete confirmation */}
        <ConfirmationDialog
          open={confirmOpen}
          onClose={() => setConfirmOpen(false)}
          onConfirm={handleConfirmDelete}
          title="Confirmation"
          message="Are you sure you want to delete this record?"
          confirmText="Delete"
          confirmColor="error"
          loading={loadingDelete}
        />

        {/* Approve / reject confirmation */}
        <ConfirmationDialog
          open={submitConfirmOpen}
          onClose={() => setSubmitConfirmOpen(false)}
          onConfirm={handleSubmitAll}
          title="Confirmation"
          message={submitMessage}
          confirmText="Submit"
          cancelText="Cancel"
          confirmColor="primary"
          loading={submitLoading}
        />

        {/* Customer logs dialog */}
        <Dialog
          open={logOpen}
          onClose={() => setLogOpen(false)}
          fullWidth
          maxWidth="lg"
          sx={{
            "& .MuiDialog-container": {
              alignItems: "flex-start",
              marginTop: "50px",
            },
          }}
        >
          <DialogTitle>Customer Logs - {cusName}</DialogTitle>

          {logLoading && <LinearProgress />}

          <DialogContent>
            <DataTable
              data={logRows}
              columns={logColumns}
              loading={logLoading}
              title=""
              style={{ opacity: logLoading ? 0.6 : 1 }}
            />

            <Box mt={2} display="flex" justifyContent="flex-end">
              <button
                onClick={() => setLogOpen(false)}
                style={{
                  background: "#e74c3c",
                  color: "#fff",
                  border: "none",
                  padding: "6px 16px",
                  borderRadius: "4px",
                  cursor: "pointer",
                }}
              >
                Close
              </button>
            </Box>
          </DialogContent>
        </Dialog>
      </Box>
    </Wrapper>
  );
}

export default AccountMas;