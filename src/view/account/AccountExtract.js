import React, { useEffect, useState } from "react";
import Layout from "../../layout";
import {
  Box,
  Grid,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  TextField,
  Autocomplete,
  IconButton, Button,
  Backdrop, CircularProgress as MuiCircularProgress,
  Typography
} from "@mui/material";
import { useNavigate, useParams, useLocation } from "react-router-dom";
import api from "../../services/api";
import DataTable from "../../utils/dataTable";
import "../../assets/css/accountMas.css";
import useToast from "../../utils/useToast";
import { DownloadCSV } from "../../utils/Download CSV/DownloadCSV";
import { AiOutlineFileExcel } from "react-icons/ai";
import CircularProgress from "../../utils/CircularProgressLoading";
import dayjs from "dayjs";
import { useSnackbar } from "notistack";
import { getMasterPanel } from "../../services/masterPanelService";
import usePageTitle from "../../services/usePageTitle";

function AccountExtract() {
  const navigate = useNavigate();
  const params = useParams();

  const [regionData, setRegionData] = useState([]);
  const [accTypeData, setAccTypeData] = useState([]);
  const [userTypeData, setUserTypeData] = useState([]);
  const [userData, setUserData] = useState([]);

  const [selectedRegion, setSelectedRegion] = useState(0);
  const [selectedAccType, setSelectedAccType] = useState(2);
  const [selectedUserType, setSelectedUserType] = useState(0);
  const [selectedUser, setSelectedUser] = useState(0);
  const [progress, setProgress] = useState(null);
  const [progress1, setProgress1] = useState(false);
  const [pageLoading, setPageLoading] = useState(false);

  const [tableData, setTableData] = useState([]);
  const [loading, setLoading] = useState(false);
  const [selactiveStat, setActiveStat] = useState("1")

  const [masterPanel, setMasterPanel] = useState({});
  usePageTitle(`${masterPanel["ACCM"] || "Account"} Master Extract`)

  useEffect(() => {
    const loadMasterPanel = async () => {
      const data = await getMasterPanel();
      setMasterPanel(data);
    };
    loadMasterPanel();
  }, []);

  const toast = useToast();
  const location = useLocation()
  const URL = location.pathname.split('/')[2]
  const { enqueueSnackbar } = useSnackbar()

  // ---------------- DECODE PARAMS ----------------
  const decode = (val) => {
    try {
      return Number(atob(val));
    } catch {
      return 0;
    }
  };

  const decodedParams = {
    country: decode(params.country),
    accType: decode(params.accType),
    userType: decode(params.userType),
    user: decode(params.user),
    type: decode(params.type)
  };

  // ---------------- FETCH FILTER DATA ----------------
  const fetchRegions = async () => {
    try {
      const res = await api.post("/getZoneData");
      setRegionData(res.data.data || []);
    } catch (err) {
      console.error(err);
    }
  };

  const fetchAccType = async () => {
    try {
      const res = await api.post("/getCustomerType"); // create if not exists
      setAccTypeData(res.data.data || []);
    } catch (err) {
      console.error(err);
    }
  };

  const fetchUserType = async () => {
    try {
      const res = await api.post("/getAccountuserType");
      setUserTypeData(res.data.data || []);
    } catch (err) {
      console.error(err);
    }
  };

  const fetchUsers = async () => {
    try {
      const res = await api.post("/getUserListZone", {
        country: selectedRegion,
        user_type: selectedUserType,
      });
      setUserData(res.data.data || []);
    } catch (err) {
      console.error(err);
    }
  };

  // ---------------- FETCH TABLE DATA ----------------
  const fetchExtractData = async (payload) => {
    try {
      setLoading(true);
      console.log("deocded value payload", payload)
      const res = await api.post("/getAccountExtract", payload);

      setTableData(
        (res.data.data || []).map((item, index) => ({
          ...item,
          sl: index + 1,
        })),
      );
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  // ---------------- INITIAL LOAD ----------------
  useEffect(() => {
    fetchRegions();
    fetchAccType();
    fetchUserType();
  }, []);

  // ---------------- DEPENDENT USERS ----------------
  useEffect(() => {
    fetchUsers();
  }, [selectedRegion, selectedUserType]);

  // ---------------- PREFILL FROM URL ----------------
  useEffect(() => {
    if (decodedParams.country) setSelectedRegion(decodedParams.country);
    if (decodedParams.accType) setSelectedAccType(decodedParams.accType);
    if (decodedParams.userType) setSelectedUserType(decodedParams.userType);
    if (decodedParams.user) setSelectedUser(decodedParams.user);
    if (decodedParams.type) setActiveStat(decodedParams.type)

    if (
      decodedParams.country ||
      decodedParams.accType ||
      decodedParams.userType ||
      decodedParams.user ||
      decodedParams.type
    ) {
      fetchExtractData(decodedParams);
    }
  }, [params]);

  const handleDownloadCSV = async () => {
    if ((!selectedRegion || !selectedAccType) && URL !== 'extract_new') {
      toast.error(`Please select ${masterPanel["ZONE"] || "Zone"} and ${masterPanel["ACCM"] || "Account"} Type`);
      return;
    }
    try {
      setProgress1(true)
      let FormattedData = tableData.map((val) => ({
        ...val, id: `${val.main_id}_${val.sub_id}`,
        user_name: `${val.u_fname || ""} ${val.u_lname || ""}`,
        create_dt: val?.create_dt ? dayjs(val?.create_dt).format("DD-MM-YYYY HH:mm") : ''
      }))

      let AccName = Number(selectedAccType) === 1 ? "HCP" : Number(selectedAccType) === 2 ? "Retailer" : null

      const safeColumns = ExcelColumns.map(
        ({ renderCell, renderHeader, ...rest }) => rest,
      );

      const meta = {
        "": `${masterPanel["ACCM"] || "Account"} Master Extract (${AccName})`,
        Date: `Date:${dayjs().format("DD MMM YYYY")}`
      }
      DownloadCSV(
        FormattedData,
        safeColumns,
        `${masterPanel["ACCM"] || "Account"}_Master_Extract_(${AccName})`,
        setProgress,
        enqueueSnackbar,
        meta,
      );
    } catch (error) {
      console.log(error);
    } finally {
      setProgress1(false)
    }
  }

  // ---------------- EXTRACT (extract_new route) EXCEL EXPORT ----------------
  // On the extract_new route the DataTable isn't rendered, so the regular
  // `loading` state has no visible effect there. pageLoading drives a
  // full-page Backdrop spinner specifically for that route while the
  // extract request/build runs.
  const handleExtractCSV = async () => {

    try {
      setProgress1(true)
      setPageLoading(true)
      let payload = {
        country: selectedRegion,
        accType: selectedAccType,
        user: selectedUser,
        userType: selectedUserType,
        type: selactiveStat

      }
      let response = await api.post('/getAccountExtract', payload)
      let extData = Array.isArray(response.data.data) ? response.data.data : []
      let FormattedData = extData.map((val, index) => ({
        ...val, id: `${val.main_id}_${val.sub_id}`,
        sl: index + 1,
        user_name: `${val.u_fname || ""} ${val.u_lname || ""}`,
        create_dt: val.create_dt ? dayjs(val.create_dt).format('DD-MM-YYYY HH:mm') : ''
      }))

      let AccName = Number(selectedAccType) === 1 ? "HCP" : Number(selectedAccType) === 2 ? "Retailer" : null

      const safeColumns = ExcelColumns.map(
        ({ renderCell, renderHeader, ...rest }) => rest,
      );

      const meta = {
        "": `${masterPanel["ACCM"] || "Account"} Master Extract (${AccName})`,
        Date: `Date:${dayjs().format("DD MMM YYYY")}`
      }
      DownloadCSV(
        FormattedData,
        safeColumns,
        `${masterPanel["ACCM"] || "Account"}_Master_Extract_(${AccName})`,
        setProgress,
        enqueueSnackbar,
        meta,
      );
    }
    catch (err) {
      console.log("Extract CSV Error", err)
    } finally {
      setProgress1(false)
      setPageLoading(false)
    }
  }

  // ---------------- LOAD BUTTON ----------------
  const handleLoad = () => {
    if ((!selectedRegion || !selectedAccType) && URL !== 'extract_new') {
      toast.error(`Please select ${masterPanel["ZONE"] || "Zone"} and ${masterPanel["ACCM"] || "Account"} Type`);
      return;
    }

    const encode = (val) => btoa(val || 0);

    navigate(
      `/reports/extract/${encode(selectedRegion)}/${encode(
        selectedAccType,
      )}/${encode(selectedUserType)}/${encode(selectedUser)}/${encode(selactiveStat)}`,
    );
  };

  // ---------------- TABLE COLUMNS ----------------
  const columns = [
    { field: "sl", headerName: "SL", sortable: true, width: 80 },

    { field: "reg_name", headerName: masterPanel["REGN"] || "Region", sortable: true, width: 120 },

    { field: "emp_code", headerName: `SO/${masterPanel["USER"] || "User"} Code`, sortable: true, width: 120 },

    {
      field: "user_name",
      headerName: `SO/${masterPanel["USER"] || "User"} Name`,
      sortable: true,
      width: 150,
      renderCell: ({ row }) => `${row.u_fname || ""} ${row.u_lname || ""}`,
    },

    { field: "so_hq_name", headerName: "SO/HQ", sortable: true, width: 120 },

    {
      field: "id",
      headerName: "ID",
      sortable: true,
      width: 140,
      renderCell: ({ row }) => `${row.main_id}_${row.sub_id}`,
    },

    // { field: "stk_name", headerName: masterPanel["STKS"] || "Distributor", sortable: true, width: 150 },

    { field: "sup_name", headerName: "WD Name", sortable: true, width: 150 },

    { field: "clinic_name", headerName: "Store Name", sortable: true, width: 150 },

    {
      field: "P_class",
      headerName: masterPanel["PCLS"] || "Potential Class",
      sortable: true,
      width: 120,
      renderCell:(params)=>(
        <Typography sx={{fontSize:'13px'}}>
        {params.row.P_class}
        </Typography>
      )
    },
    {
      field: "l_class",
      headerName:"Loyalty Class",
      sortable: true,
      width: 120,
      renderCell:(params)=>(
        <Typography sx={{fontSize:'13px'}}>
          {params.row.l_class} 
        </Typography>
      )
    },
    {
      field: "cus_visit_freq",
      headerName: "Frequency Class",
      sortable: true,
      width: 120,
      type:'alignright'
    },

    { field: "area_name", headerName: masterPanel["AREA"] || "Area", sortable: true, width: 150 },
    { field:"", headerName:'KOL'},
    { field: "beat_name", headerName: `${masterPanel["BEAT"] || "Beat"}/${masterPanel["TERR"] || "Territory"}`, sortable: true, width: 150 },

    { field: "mobile", headerName: "Mobile No. | Email ID", sortable: true, 
      width: 150,
      renderCell:(params)=>(
        <Typography>{params.row.mobile?`${params.row.mobile} | `:''}{params.row.email?`${params.row.email}`:''}</Typography>
      )
    },
  ];

  const ExcelColumns = [
    { field: "sl", headerName: "SL NO" },
    { field: "reg_name", headerName: masterPanel["REGN"] || "Region" },
    { field: "emp_code", headerName: `SO/${masterPanel["USER"] || "User"} Code` },
    { field: "user_name", headerName: `SO/${masterPanel["USER"] || "User"} Name` },
    { field: "so_hq_name", headerName: "SO/HQ" },
    { field: "id", headerName: "Customer ID" },
    { field: "stk_name", headerName: masterPanel["STKS"] || "Distributor" },
    { field: "sup_name", headerName: "WD Name" },
    { field: "clinic_name", headerName: "Store Name" },
    { field: "P_class", headerName: masterPanel["PCLS"] || "Potential Class" },
    { field: "cus_visit_freq", headerName: "Frequency Class" },
    { field: "area_name", headerName: masterPanel["AREA"] || "Area" },
    { field: "beat_name", headerName: `${masterPanel["BEAT"] || "Beat"}/${masterPanel["TERR"] || "Territory"}` },
    { field: "mobile", headerName: "Mobile No" },
    { field: "create_dt", headerName: "Created Date" }
   ]

  return (
    <Layout
      breadcrumb={[
        { label: "Home", path: "/" },
        { label: masterPanel["ACCM"] || "Account", path: location.pathname },
        { label: `${masterPanel["ACCM"] || "Account"} Master Extract`, path: location.pathname },
      ]}
    >
      {URL === 'extract_new' && (
        <Backdrop
          open={pageLoading}
          sx={{ color: '#fff', zIndex: (theme) => theme.zIndex.drawer + 1 }}
        >
          <MuiCircularProgress color="inherit" />
        </Backdrop>
      )}
      <Box
        p={2}
        sx={{ borderRadius: 1 }}
        display="flex"
        flexDirection="column"
        gap={2}
      >
        <Box>
          <h2 >{masterPanel["ACCM"] || "Account"} Master Extract</h2>
        </Box>

        <Box sx={{
          backgroundColor: "#fff", boxShadow:
            "0 1px 3px rgba(0,0,0,0.07), 0 4px 12px rgba(0,0,0,0.04)",
          padding: "16px 18px",
          borderRadius: "10px",
        }} >
          <Grid container spacing={2}>
             {/* USER TYPE */}
            <Grid size={{ xs: 12, md: 2, lg: 2 }}>
              <FormControl fullWidth size="small">
                <InputLabel>{masterPanel["USER"] || "User"} Type</InputLabel>
                <Select
                  value={selectedUserType}
                  label={`${masterPanel["USER"] || "User"} Type`}
                  onChange={(e) => {
                    setSelectedUserType(e.target.value);
                    setSelectedUser(0);
                  }}
                  MenuProps={{ PaperProps: { style: { maxHeight: 200 } } }}
                >
                  <MenuItem value={0}>All</MenuItem>
                  {userTypeData
                    .map((u) => (
                      <MenuItem key={u.id} value={u.id}>
                        {u.client_alias}
                      </MenuItem>
                    ))}
                </Select>
              </FormControl>
            </Grid>

            {/* ZONE */}
            <Grid size={{ xs: 12, md: 2, lg: 2 }}>
              <FormControl required={URL !== 'extract_new'} fullWidth size="small">
                <InputLabel>{masterPanel["ZONE"] || "Zone"}</InputLabel>
                <Select
                  value={selectedRegion}
                  label={masterPanel["ZONE"] || "Zone"}
                  onChange={(e) => {
                    setSelectedRegion(e.target.value)
                    setSelectedUser(0);
                  }}
                  MenuProps={{ PaperProps: { style: { maxHeight: 200 } } }}
                >
                  <MenuItem value={0}>Select</MenuItem>
                  {regionData.map((r) => (
                    <MenuItem key={r.id} value={r.id}>
                      {r.zone_name}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Grid>

            {/* ACCOUNT TYPE */}
            <Grid size={{ xs: 12, md: 2, lg: 2 }}>
              <FormControl required fullWidth size="small">
                <InputLabel>{masterPanel["ACCM"] || "Account"} Type</InputLabel>
                <Select
                  value={selectedAccType}
                  label={`${masterPanel["ACCM"] || "Account"} Type`}
                  onChange={(e) => setSelectedAccType(e.target.value)}
                  MenuProps={{ PaperProps: { style: { maxHeight: 200 } } }}
                >
                  {accTypeData.map((a) => (
                    <MenuItem key={a.id} value={a.id}>
                      {a.cus_type_name}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Grid>

           {/* USER */}
            <Grid size={{ xs: 12, md: 2, lg: 2.8 }}>
              <Autocomplete
                size="small"
                options={[{ user_id: 0, user_name: "All" }, ...userData]}
                getOptionLabel={(option) => option.user_name || ""}
                isOptionEqualToValue={(option, value) => option.user_id === value.user_id}
                renderOption={(props, option) => {
                  const { key, ...rest } = props;
                  return (
                    <li {...rest} key={option.user_id}>
                      {option.user_name}
                    </li>
                  );
                }}
                value={
                  userData.find((u) => Number(u.user_id) === Number(selectedUser)) ||
                  (selectedUser === 0 ? { user_id: 0, user_name: "All" } : null)
                }
                onChange={(e, val) => setSelectedUser(val ? val.user_id : "")}
                renderInput={(params) => (
                  <TextField {...params} label={masterPanel["USER"] || "User"} size="small" />
                )}
              />
            </Grid>
            <Grid size={{ xs: 12, md: 2, lg: 1.5 }}>
              <FormControl fullWidth>
                <InputLabel id="type">Type</InputLabel>
                <Select labelId="type" label="type" size="small" value={selactiveStat} onChange={(e) => setActiveStat(e.target.value)}  >
                  <MenuItem value="1">Active</MenuItem>
                  <MenuItem value="2">In Active</MenuItem>
                </Select>
              </FormControl>
            </Grid>

            {/* LOAD BUTTON */}
            {URL !== 'extract_new' &&
              <Grid size={{ xs: 12, md: 2, lg: 1 }}>
                <button
                  onClick={handleLoad}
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
              </Grid>}
            <Grid size={{ xs: 12, md: 2, lg: 1 }}>
              <Button
                disabled={progress1}
                fullWidth
                variant="contained"
                color="warning"
                sx={{ height: '2.4rem', width: '2rem' }}

                onClick={() => URL !== 'extract_new' ? handleDownloadCSV() : handleExtractCSV()}
              >
                Excel
              </Button>
            </Grid>
          </Grid>
        </Box>

        {/* ---------------- TABLE ---------------- */}
        <Box>
          {URL !== 'extract_new' &&
            <DataTable
              data={tableData}
              columns={columns}
              loading={loading}
              title={`${masterPanel["ACCM"] || "Account"} Extract List`}
              sx={{
                background: "#fff",
                borderRadius: "10px",
                boxShadow:
                  "0 1px 3px rgba(0,0,0,0.07), 0 4px 12px rgba(0,0,0,0.04)",
              }}
            />}
        </Box>
      </Box>
    </Layout>
  );
}

export default AccountExtract;