import React, { useState, useEffect } from "react";
import Layout from "../../layout";
import { Box, Button, FormControl, IconButton, InputLabel, MenuItem, Select } from "@mui/material";
import DataTable from "../../utils/dataTable";
import axios from "../../services/api";
import { useNavigate, useParams } from "react-router-dom";
import useToast from "../../utils/useToast";
import ConfirmationDialog from "../../utils/confirmDialog";
import usePageTitle from "../../services/usePageTitle";
import { MdOutlineEdit } from "react-icons/md";
import DeleteIcon from "@mui/icons-material/Delete";
import AddBoxIcon from "@mui/icons-material/AddBox";
import VisibilityIcon from "@mui/icons-material/Visibility";
import DetailingMapping from "./DetailingMapping";

const safeDecode = (v) => { try { return v ? atob(v) : "0"; } catch { return "0"; } };

const UploadDetailing = () => {
    const { typeId } = useParams();
    const navigate = useNavigate();
    const showAlert = useToast();
    usePageTitle("Upload Detailing");

    const docTypeId = safeDecode(typeId);
    const [types, setTypes] = useState([]);
    const [tableData, settableData] = useState([]);
    const [loading, setLoading] = useState(true);
    const [accStat, setAccStat] = useState(null);
    const [mapDetId, setMapDetId] = useState(null);
    const [confirmDialog, setConfirmDialog] = useState({ open: false, row: null });

    const applyAccStat = (stat) => {
        if (stat !== null && stat !== undefined) {
            setAccStat(String(stat));
            localStorage.setItem("acc_stat", stat);
        }
    };

    const teamText = (r) => [
        Number(r.med_stat) === 1 && "Medical Representative",
        Number(r.kam_stat) === 1 && "Key Account Manager",
        Number(r.mer_stat) === 1 && "Merchandiser",
    ].filter(Boolean).join(",");

    const fetchTableData = async () => {
        try {
            setLoading(true);
            const res = await axios.post("/getDetailingList", { doc_type_id: docTypeId });
            const data = Array.isArray(res?.data?.data) ? res.data.data.map((row, index) => ({
                ...row, id: row.det_id, index: index + 1, team: teamText(row),
            })) : [];
            settableData(data);
            applyAccStat(res?.data?.acc_stat);
        } catch (error) {
            console.error(error);
            settableData([]);
            applyAccStat(error?.response?.data?.acc_stat);
        } finally {
            setLoading(false);
        }
    };

    const fetchTypes = async () => {
        try {
            const res = await axios.post("/getDetailingMasters");
            setTypes(res?.data?.types || []);
        } catch (error) { console.error(error); }
    };

    useEffect(() => { fetchTypes(); }, []);
    useEffect(() => { fetchTableData(); }, [docTypeId]);

    const changeType = (val) => {
        navigate(Number(val) > 0 ? `/detailing/add_det/${btoa(String(val))}` : `/detailing/add_det`);
    };

    const deleteDetailing = async () => {
        try {
            const res = await axios.post("/delete_edet", { det_id: confirmDialog.row?.row?.det_id });
            if (res?.data?.status === 200) {
                showAlert.success("Deleted Successfully");
                fetchTableData();
            } else {
                showAlert.error("Unable to Update");
            }
        } catch (error) {
            console.error(error);
            showAlert.error("Unable to Update. Please Contact Admin!!");
        } finally {
            setConfirmDialog({ open: false, row: null });
        }
    };

    const columns = [
        { field: "index", headerName: "#", filterable: true, sortable: true },
        { field: "doc_title", headerName: "Title", filterable: true, sortable: true },
        { field: "sub_name", headerName: "Range", filterable: true, sortable: true },
        { field: "doc_name", headerName: "Type", filterable: true, sortable: true },
        { field: "bu_name", headerName: "Business Unit", filterable: true, sortable: true },
        { field: "reg_name", headerName: "Region", filterable: true, sortable: true },
        { field: "team", headerName: "Team", filterable: true, sortable: true },
        {
            field: "map",
            headerName: "Map",
            renderCell: (row) => (
                <IconButton size="small" onClick={() => setMapDetId(row?.row?.det_id)}>
                    {Number(row?.row?.cnt) === 0
                        ? <AddBoxIcon sx={{ color: "#f74a4a" }} fontSize="small" />
                        : <VisibilityIcon sx={{ color: "green" }} fontSize="small" />}
                </IconButton>
            ),
        },
        {
            field: "",
            headerName: "Action",
            renderCell: (row) => (
                <>
                    {[0, 2].includes(Number(accStat)) && (
                        <IconButton className='updateBtn' size="small"
                            onClick={() => navigate(`/detailing/add_new_detailing/${btoa(String(row?.row?.det_id))}`)}>
                            <MdOutlineEdit size={15} />
                        </IconButton>
                    )}
                    {[0, 2].includes(Number(accStat)) && (
                        <IconButton className='deleteBtn' size="small" onClick={() => setConfirmDialog({ open: true, row })}>
                            <DeleteIcon size={15} />
                        </IconButton>
                    )}
                </>
            ),
        },
    ];

    return (
        <Layout breadcrumb={[
            { label: "Home", path: "/" },
            { label: "Detailing", path: "/detailing/add_det" },
            { label: "Upload Detailing" },
        ]}>
            <Box p={2} display="flex" flexDirection="column" gap={2}>
                <Box display="flex" justifyContent="space-between" alignItems="center">
                    <h1 className="mainTitle">Upload Detailing</h1>
                    {[0, 1, 2].includes(Number(accStat)) && (
                        <Button variant="contained" sx={{ textTransform: "none" }} onClick={() => navigate("/detailing/add_new_detailing")}>
                            Upload New Detailing
                        </Button>
                    )}
                </Box>
                <Box sx={{ backgroundColor: "white", borderRadius: "6px", p: 2 }}>
                    <FormControl size="small" sx={{ width: 260, mb: 2 }}>
                        <InputLabel id="docType">Type</InputLabel>
                        <Select labelId="docType" label="Type" value={docTypeId} onChange={(e) => changeType(e.target.value)}>
                            <MenuItem style={{ fontSize: "11px" }} value="0">Select Document Type</MenuItem>
                            {types.map((t) => (
                                <MenuItem key={t.id} style={{ fontSize: "11px" }} value={String(t.id)}>{t.doc_name}</MenuItem>
                            ))}
                        </Select>
                    </FormControl>
                    <DataTable columns={columns} data={tableData} loading={loading} />
                </Box>
            </Box>

            <DetailingMapping
                open={!!mapDetId}
                detId={mapDetId}
                mode={1}
                canEdit={[0, 2].includes(Number(accStat))}
                onClose={() => setMapDetId(null)}
                onChanged={fetchTableData}
            />
            <ConfirmationDialog
                open={confirmDialog.open}
                onClose={() => setConfirmDialog({ open: false, row: null })}
                onConfirm={deleteDetailing}
                title="Delete Detailing"
                message="Are you sure you want Delete this Detailing?"
                confirmText="Yes"
                cancelText="Cancel"
                confirmColor="primary"
            />
        </Layout>
    );
};

export default UploadDetailing;