import React, { useEffect, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import {
  Box,
  Grid,
  FormControl,
  FormHelperText,
  InputLabel,
  Select,
  MenuItem,
  Button,
  Typography,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  CircularProgress,
  IconButton
} from "@mui/material";
import { FaEdit, FaTrash, FaRegEye, FaPlus } from "react-icons/fa";
import { jwtDecode } from "jwt-decode";
import CloseIcon from "@mui/icons-material/Close";
import api from "../../services/api";
import DataTable from "../../utils/dataTable";
import Layout from "../../layout";
import useToast from "../../utils/useToast";
import ConfirmationDialog from "../../utils/confirmDialog";
import usePageTitle from "../../services/usePageTitle";

const emptyMapForm = { map_id: 0, cat: 0, sub: 0, rep: 0, sort: -1 };
const emptyMapErrors = { cat: "", sub: "" };

function UploadDetailingList() {
  const location = useLocation();
  const navigate = useNavigate();
  const params = useParams();
  const toast = useToast();

  const isMrt = location.pathname.toLowerCase().includes("mrt");
  const mode = isMrt ? 2 : 1;
  const formPath = isMrt ? "/detailing/add_new_detailing_mrt" : "/detailing/add_new_detailing";
  const listPath = isMrt ? "/detailing/add_det_mrt" : "/detailing/add_det";
  const list2path = isMrt ? "detailing/add_det_mrt" : "detailing/add_det";

  let doctypeSel = 0;
  try {
    doctypeSel = params.typeId ? Number(atob(params.typeId)) || 0 : 0;
  } catch (err) {
    doctypeSel = 0;
  }

  const [accStat, setAccStat] = useState(null);
  const hasStat = (allowed) => accStat !== null && allowed.includes(Number(accStat));
  const canAdd = hasStat([0, 1, 2]);
  const canModify = hasStat([0, 2]);

  useEffect(() => {
    const resolveAccStat = async () => {
      setAccStat(null);
      try {
        const res = await api.post("/getAccStat", { menu_url: list2path });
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
  }, [listPath]);

  const [userType, setUserType] = useState(null);
  const [doctypeoptions, setDoctypeOptions] = useState([]);
  const [tableData, setTableData] = useState([]);
  const [tableLoading, setTableLoading] = useState(true);
  const [modifyLoading, setModifyLoading] = useState(false);
  const [mapOpen, setMapOpen] = useState(false);
  const [mapLoading, setMapLoading] = useState(false);
  const [mapDetId, setMapDetId] = useState(0);
  const [mapViewData, setMapViewData] = useState([]);
  const [mapCatOptions, setMapCatOptions] = useState([]);
  const [mapSubOptions, setMapSubOptions] = useState([]);
  const [mapRepOptions, setMapRepOptions] = useState([]);
  const [mapSortOptions, setMapSortOptions] = useState([]);
  const [mapEditOrd, setMapEditOrd] = useState(null);
  const [mapForm, setMapForm] = useState(emptyMapForm);
  const [mapErrors, setMapErrors] = useState(emptyMapErrors);
  const [originalMap, setOriginalMap] = useState(null);
  const [confirmationDialog, setConfirmationDialog] = useState({
    open: false,
    title: "",
    message: "",
    onConfirm: null,
    confirmText: "Confirm",
    cancelText: "Cancel",
    confirmColor: "primary"
  });

  const isMapChanged =
    mapForm.map_id === 0 ||
    ["cat", "sub", "rep", "sort"].some(
      (key) => Number(mapForm[key]) !== Number(originalMap?.[key])
    );

  useEffect(() => {
    const fetchCatTypeData = async () => {
      try {
        const response = await api.post("/catData", { mode });
        setDoctypeOptions(Array.isArray(response.data.data) ? response.data.data : []);
      } catch (err) {
        console.log("Cat type Error", err);
      }
    };
    fetchCatTypeData();
  }, [location.pathname]);

  const fetchDoctypeData = async () => {
    try {
      setTableLoading(true);
      const response = await api.post("/getdoc_type_det", {
        doc_type_id: doctypeSel,
        id: isMrt ? 1 : 0
      });
      const data = Array.isArray(response.data.data) ? response.data.data : [];

      const teamData = data.map((val, i) => {
        const team = [];
        if (Number(val.med_stat) === 1) team.push("Medical Representative");
        if (Number(val.kam_stat) === 1) team.push("Key Account Manager");
        if (Number(val.mer_stat) === 1) team.push("Merchandiser");
        return { ...val, team: team.join(", "), sl: i + 1 };
      });

      setTableData(teamData);
    } catch (err) {
      console.log("Cat type Error", err);
      toast.error("something went wrong Try again!!");
    } finally {
      setTableLoading(false);
    }
  };

  useEffect(() => {
    fetchDoctypeData();
  }, [doctypeSel, location.pathname]);

  useEffect(() => {
    const token = localStorage.getItem("session-token");
    if (token) {
      try {
        const decoded = jwtDecode(token);
        setUserType(decoded.user_type);
      } catch (err) {
        console.log(err);
      }
    }
  }, []);

  useEffect(() => {
    if (!mapOpen || Number(mapForm.cat) === 0) {
      setMapSubOptions([]);
      return;
    }
    const fetchSub = async () => {
      try {
        const response = await api.post("/getDocSubCatData", { doc_cat_id: mapForm.cat, mode });
        setMapSubOptions(Array.isArray(response.data.data) ? response.data.data : []);
      } catch (err) {
        console.log("sub cat err", err);
      }
    };
    fetchSub();
  }, [mapForm.cat, mapOpen]);

  useEffect(() => {
    if (!mapOpen || Number(mapForm.sub) === 0) {
      setMapSortOptions([]);
      return;
    }

    let cancelled = false;

    const fetchSort = async () => {
      try {
        const response = await api.post("/getMapSortOrder", {
          doc_cat_sub_id: mapForm.sub,
          rep_form_id: mode === 1 ? mapForm.rep : 0
        });

        if (cancelled) return;

        const options = Array.isArray(response.data.data) ? response.data.data : [];
        setMapSortOptions(options);

        const own = options.find((o) => Number(o.id) === Number(mapForm.map_id));
        let match = null;

        if (mapEditOrd !== null) {
          match =
            own ||
            options
              .filter((o) => Number(o.ord_id) < Number(mapEditOrd))
              .sort((a, b) => Number(b.ord_id) - Number(a.ord_id))[0];
          setMapEditOrd(null);
        } else if (
          mapForm.map_id > 0 &&
          Number(mapForm.sort) === -1 &&
          Number(mapForm.sub) === Number(originalMap?.sub) &&
          Number(mapForm.rep) === Number(originalMap?.rep)
        ) {
          match = own;
        }

        if (match) {
          setMapForm((prev) => ({ ...prev, sort: Number(match.id) }));
          setOriginalMap((prev) => prev && { ...prev, sort: Number(match.id) });
        }
      } catch (err) {
        if (!cancelled) {
          console.log("sort order err", err);
          setMapSortOptions([]);
        }
      }
    };

    fetchSort();

    return () => {
      cancelled = true;
    };
  }, [mapOpen, mapForm.map_id, mapForm.sub, mapForm.rep, mapForm.sort, mapEditOrd]);

  const closeConfirmationDialog = () => {
    setConfirmationDialog((prev) => ({ ...prev, open: false }));
  };

  const showDeleteConfirmation = (row) => {
    setConfirmationDialog((prev) => ({
      ...prev,
      open: true,
      title: "Confirmation",
      message: "Are you sure you want Delete this Detailing?",
      confirmText: "OK",
      cancelText: "Close",
      confirmColor: "primary",
      onConfirm: () => handleDelete(row)
    }));
  };

  const handleEdit = (row) => {
    navigate(`${formPath}/${btoa(String(row.det_id))}`);
  };

  const handleDelete = async (row) => {
    try {
      setModifyLoading(true);
      const response = await api.post("/delete_edet", { user_id: row.det_id });
      if (response.data.status === 200) {
        toast.success(response.data.message);
        await fetchDoctypeData();
      } else {
        toast.error(response.data.message);
      }
    } catch (err) {
      console.log("delete Error", err);
      toast.error("something went wrong Try again!!");
    } finally {
      setModifyLoading(false);
      closeConfirmationDialog();
    }
  };

  const loadMapRows = async (detId) => {
    try {
      setMapLoading(true);
      const response = await api.post("/getDocMapData", { doc_id: detId, mode });
      setMapViewData(Array.isArray(response.data.data) ? response.data.data : []);
    } catch (err) {
      console.log("map view err", err);
      toast.error("something went wrong Try again!!");
    } finally {
      setMapLoading(false);
    }
  };

  const handleMapview = async (row) => {
    setMapDetId(row.det_id);
    setMapForm(emptyMapForm);
    setMapErrors(emptyMapErrors);
    setMapEditOrd(null);
    setMapViewData([]);
    setMapOpen(true);
    try {
      const catRes = await api.post("/getDocCatData", { mode });
      setMapCatOptions(Array.isArray(catRes.data.data) ? catRes.data.data : []);
      if (mode === 1) {
        const repRes = await api.post("/getRepFormData");
        setMapRepOptions(Array.isArray(repRes.data.data) ? repRes.data.data : []);
      }
    } catch (err) {
      console.log("map master err", err);
    }
    await loadMapRows(row.det_id);
  };

  const handleCloseMap = () => {
    setMapOpen(false);
    setMapForm(emptyMapForm);
    setMapErrors(emptyMapErrors);
    setMapEditOrd(null);
  };

  const handleMapEdit = (row) => {
    const values = {
      map_id: Number(row.map_id) || 0,
      cat: Number(row.doc_cat_id) || 0,
      sub: Number(row.doc_cat_sub_id) || 0,
      rep: Number(row.rep_form_id) || 0,
      sort: -1
    };
    setMapErrors(emptyMapErrors);
    setMapEditOrd(row.ord_id ?? null);
    setMapForm(values);
    setOriginalMap(values);
  };

  const handleMapSave = () => {
    const newErrors = { cat: "", sub: "" };
    if (Number(mapForm.cat) === 0) newErrors.cat = "Please select document category";
    if (Number(mapForm.sub) === 0) newErrors.sub = "Please select document sub category";
    setMapErrors(newErrors);

    if (newErrors.cat || newErrors.sub) {
      toast.error("Please fill all required fields");
      return;
    }

    setConfirmationDialog((prev) => ({
      ...prev,
      open: true,
      title: "Confirmation",
      message: mapForm.map_id === 0
        ? "Are you sure you want Add Mapping?"
        : "Are you sure you want Update Mapping?",
      confirmText: "Yes",
      cancelText: "Cancel",
      confirmColor: "primary",
      onConfirm: async () => {
        try {
          setModifyLoading(true);
          const response = await api.post("/addDocMapping", {
            doc_type_det_id: mapDetId,
            hidden_map_id: mapForm.map_id,
            doc_cat_id: mapForm.cat,
            doc_cat_sub_id: mapForm.sub,
            rep_form_id: mode === 1 ? mapForm.rep : 0,
            ord_id: mapForm.map_id && mapForm.sort === originalMap?.sort ? 0 : mapForm.sort
          });
          if (response.data.status === 200) {
            toast.success("Mapped Successfuly");
            setMapForm(emptyMapForm);
            setMapErrors(emptyMapErrors);
            setMapEditOrd(null);
            await loadMapRows(mapDetId);
            await fetchDoctypeData();
          } else {
            toast.error("Unable to Map");
          }
        } catch (err) {
          console.log("map save err", err);
          toast.error("something went wrong. Try again!!");
        } finally {
          setModifyLoading(false);
          closeConfirmationDialog();
        }
      }
    }));
  };

  const showMapDeleteConfirmation = (row) => {
    setConfirmationDialog((prev) => ({
      ...prev,
      open: true,
      title: "Confirmation",
      message: "Are you sure you want Delete Mapping?",
      confirmText: "Yes",
      cancelText: "Cancel",
      confirmColor: "primary",
      onConfirm: async () => {
        try {
          setModifyLoading(true);
          const response = await api.post("/deleteDocMapping", { sub_id: row.map_id });
          if (response.data.status === 200) {
            toast.success("Deleted Successfuly");
            setMapForm(emptyMapForm);
            setMapErrors(emptyMapErrors);
            setMapEditOrd(null);
            await loadMapRows(mapDetId);
            await fetchDoctypeData();
          } else {
            toast.error("Unable to Delete");
          }
        } catch (err) {
          console.log("map delete err", err);
          toast.error("something went wrong. Try again!!");
        } finally {
          setModifyLoading(false);
          closeConfirmationDialog();
        }
      }
    }));
  };

  const Documentdetcol = [
    { field: "doc_cat_name", headerName: "Category" },
    { field: "doc_sub_name", headerName: "Sub Category" },
    ...(mode === 1 ? [{ field: "rep_desc", headerName: "Report Form" }] : []),
    ...(canModify ? [{
      field: "",
      headerName: "Action",
      renderCell: ({ row }) => (
        <div style={{ display: "flex", gap: 12 }}>
          <div className="editBtn actionBtn">
            <FaEdit style={{ cursor: "pointer" }} onClick={() => handleMapEdit(row)} />
          </div>
          <div className="dltBtn actionBtn">
            <FaTrash
              style={{ cursor: "pointer", color: "red" }}
              onClick={() => showMapDeleteConfirmation(row)}
            />
          </div>
        </div>
      )
    }] : [])
  ];

  const columns = [
    { field: "sl", headerName: "" },
    { field: "doc_title", headerName: "Title" },
    { field: "sub_name", 
      headerName: "Range",
      width:200,
      renderCell:(params)=>(
        <Typography>{params.row.sub_name}</Typography>
      )
    },
    { field: "doc_name", headerName: "Type" },
    { field: "bu_name", headerName: "Business Unit" },
    { field: "reg_name", headerName: "Region" },
    {
      field: "team",
      headerName: "Team",
      renderCell: (params) => <Typography sx={{ wordWrap: "wrap" }}>{params.row.team}</Typography>,
      width: 150
    },
    ...(canAdd ? [{
      field: "",
      headerName: "Map",
      renderCell: ({ row }) => (
        <Box sx={{ cursor: "pointer" }} onClick={() => handleMapview(row)}>
          {Number(row.cnt) === 0 ? (
            <FaPlus color="#f74a4a" size={15} />
          ) : (
            <FaRegEye color="green" size={15} />
          )}
        </Box>
      )
    }] : []),
    ...(canModify ? [{
      field: "",
      headerName: "Action",
      renderCell: ({ row }) => (
        <div style={{ display: "flex", gap: 12 }}>
          <div className="editBtn actionBtn">
            <FaEdit style={{ cursor: "pointer" }} onClick={() => handleEdit(row)} />
          </div>
          <div className="dltBtn actionBtn">
            <FaTrash
              style={{ cursor: "pointer", color: "red" }}
              onClick={() => showDeleteConfirmation(row)}
            />
          </div>
        </div>
      )
    }] : [])
  ];

  usePageTitle(isMrt?'Upload New MRT':'Upload New Detailing')

  return (
    <Layout
      breadcrumb={[
        { label: "Home", path: "/" },
        { label: "Detailing", path: location.pathname },
        { label: "Upload Detailing", path: location.pathname }
      ]}
    >
      <Box p={2} sx={{ borderRadius: 1 }} display="flex" flexDirection="column" gap={2}>
        <Box sx={{ display: "flex", flexDirection: "row", justifyContent: "space-between" }}>
          <h1 className="mainTitle">Upload Detailing</h1>
          {canAdd && (
            <Button size="small" variant="contained" onClick={() => navigate(formPath)}>
              Upload New Detailing
            </Button>
          )}
        </Box>

        <Grid
          container
          spacing={2}
          sx={{
            background: "#fff",
            borderRadius: "10px",
            boxShadow: "0 1px 3px rgba(0,0,0,0.07), 0 4px 12px rgba(0,0,0,0.04)",
            padding: "16px 18px"
          }}
        >
          <Grid size={{ xs: 12, md: 2, lg: 2 }}>
            <FormControl fullWidth size="small">
              <InputLabel id="typelab">Type</InputLabel>
              <Select
                value={doctypeSel}
                label="Type"
                labelId="typelab"
                onChange={(e) => {
                  const val = Number(e.target.value);
                  navigate(val === 0 ? listPath : `${listPath}/${btoa(String(val))}`);
                }}
              >
                <MenuItem value={0}>Select Document Type</MenuItem>
                {doctypeoptions.map((val) => (
                  <MenuItem value={val.id} key={val.id}>{val.doc_name}</MenuItem>
                ))}
              </Select>
            </FormControl>
          </Grid>
        </Grid>
      </Box>

      <Box>
        <DataTable
          sx={{
            background: "#fff",
            borderRadius: "10px",
            boxShadow: "0 1px 3px rgba(0,0,0,0.07), 0 4px 12px rgba(0,0,0,0.04)"
          }}
          data={tableData}
          columns={columns}
          loading={tableLoading}
        />
      </Box>

      <Dialog
        open={mapOpen}
        onClose={handleCloseMap}
        PaperProps={{ sx: { position: "absolute", top: 2 } }}
        maxWidth="lg"
        fullWidth
      >
       <DialogTitle sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", pr: 1 }}>
            Document Detailing Mapping
            <IconButton size="small" onClick={handleCloseMap}>
                <CloseIcon />
            </IconButton>
        </DialogTitle>
        <DialogContent dividers>
          <Grid container spacing={2} sx={{ mb: 2, mt: 0 }}>
            <Grid size={{ xs: 12, md: 3 }}>
              <FormControl fullWidth size="small" error={Boolean(mapErrors.cat)}>
                <InputLabel id="mapcat">Document Category *</InputLabel>
                <Select
                  labelId="mapcat"
                  label="Document Category *"
                  value={mapForm.cat}
                  onChange={(e) => {
                    setMapForm((prev) => ({ ...prev, cat: e.target.value, sub: 0, sort: -1 }));
                    setMapErrors((prev) => ({ ...prev, cat: "", sub: "" }));
                  }}
                  MenuProps={{ PaperProps: { style: { maxHeight: 200 } } }}
                >
                  <MenuItem value={0}>Select Document Category</MenuItem>
                  {mapCatOptions.map((val) => (
                    <MenuItem value={val.id} key={val.id}>{val.doc_cat_name}</MenuItem>
                  ))}
                </Select>
                {mapErrors.cat && <FormHelperText>{mapErrors.cat}</FormHelperText>}
              </FormControl>
            </Grid>

            <Grid size={{ xs: 12, md: 3 }}>
              <FormControl fullWidth size="small" error={Boolean(mapErrors.sub)}>
                <InputLabel id="mapsub">Document Sub Category *</InputLabel>
                <Select
                  labelId="mapsub"
                  label="Document Sub Category *"
                  value={mapForm.sub}
                  onChange={(e) => {
                    setMapForm((prev) => ({ ...prev, sub: e.target.value, sort: -1 }));
                    setMapErrors((prev) => ({ ...prev, sub: "" }));
                  }}
                  MenuProps={{ PaperProps: { style: { maxHeight: 200 } } }}
                >
                  <MenuItem value={0}>Select Document Sub Category</MenuItem>
                  {mapSubOptions.map((val) => (
                    <MenuItem value={val.id} key={val.id}>{val.doc_sub_name}</MenuItem>
                  ))}
                </Select>
                {mapErrors.sub && <FormHelperText>{mapErrors.sub}</FormHelperText>}
              </FormControl>
            </Grid>

            {mode === 1 && (
              <Grid size={{ xs: 12, md: 3 }}>
                <FormControl fullWidth size="small">
                  <InputLabel id="maprep">Report Form</InputLabel>
                  <Select
                    labelId="maprep"
                    label="Report Form"
                    value={mapForm.rep}
                    onChange={(e) => setMapForm((prev) => ({ ...prev, rep: e.target.value, sort: -1 }))}
                    MenuProps={{ PaperProps: { style: { maxHeight: 200 } } }}
                  >
                    <MenuItem value={0}>Select Report Form</MenuItem>
                    {mapRepOptions.map((val) => (
                      <MenuItem value={val.Id} key={val.Id}>{val.rep_desc}</MenuItem>
                    ))}
                  </Select>
                </FormControl>
              </Grid>
            )}

            <Grid size={{ xs: 12, md: 3 }}>
              <FormControl fullWidth size="small">
                <InputLabel id="mapsort">Sorting Order</InputLabel>
                <Select
                  labelId="mapsort"
                  label="Sorting Order"
                  value={mapForm.sort}
                  onChange={(e) => setMapForm((prev) => ({ ...prev, sort: Number(e.target.value) }))}
                  MenuProps={{ PaperProps: { style: { maxHeight: 200 } } }}
                >
                  <MenuItem value={-1}>Sorting Order</MenuItem>
                  {mapSortOptions.map((val) => (
                    <MenuItem value={Number(val.id)} key={val.id}>
                      {val.doc_sub_name}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Grid>

            <Grid size={12}>
              <Box sx={{ display: "flex", gap: 2 }}>
                {mapForm.map_id === 0 ? (
                  canAdd && (
                    <Button size="small" variant="contained" color="success" disabled={modifyLoading} onClick={handleMapSave}>
                      Add
                    </Button>
                  )
                ) : (
                  <>
                    {canModify && (
                      <Button size="small" variant="contained" color="warning" disabled={modifyLoading || !isMapChanged} onClick={handleMapSave}>
                        Update
                      </Button>
                    )}
                    <Button
                      size="small"
                      variant="contained"
                      color="error"
                      onClick={() => {
                        setMapForm(emptyMapForm);
                        setMapErrors(emptyMapErrors);
                        setMapEditOrd(null);
                      }}
                    >
                      Clear
                    </Button>
                  </>
                )}
              </Box>
            </Grid>
          </Grid>

          {mapLoading && (
            <Box sx={{ display: "flex", justifyContent: "center", p: 3 }}>
              <CircularProgress />
            </Box>
          )}
          {!mapLoading && <DataTable columns={Documentdetcol} data={mapViewData} />}
        </DialogContent>
        <DialogActions>
          <Button variant="contained" color="error" onClick={handleCloseMap}>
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
    </Layout>
  );
}

export default UploadDetailingList;