import React, { useState, useEffect } from 'react'
import Layout from '../../../layout'
import {
    Box, TextField, Button, FormControl, InputLabel, Select, MenuItem,
    IconButton, Typography, RadioGroup, FormControlLabel, Radio, FormLabel,
    Checkbox, ListItemText, OutlinedInput
} from '@mui/material'
import Tab from '@mui/material/Tab';
import TabContext from '@mui/lab/TabContext';
import TabList from '@mui/lab/TabList';
import TabPanel from '@mui/lab/TabPanel';
import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider';
import { AdapterDayjs } from '@mui/x-date-pickers/AdapterDayjs';
import { DatePicker } from '@mui/x-date-pickers/DatePicker';
import dayjs from 'dayjs';
import DataTable from '../../../utils/dataTable';
import axios from "../../../services/api";
import DeleteIcon from "@mui/icons-material/Delete";
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import useToast from "../../../utils/useToast";
import ConfirmationDialog from "../../../utils/confirmDialog";
import { MdOutlineEdit } from "react-icons/md";
import usePageTitle from '../../../services/usePageTitle'

const tabStyle = { fontWeight: 600, fontSize: '1.1rem' }
const menuStyle = { PaperProps: { style: { maxHeight: 200 } } }

const currentMonth = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

// "YYYY-MM" string  <->  dayjs helpers
const monthToDayjs = (m) => {
    if (!m) return null;
    const d = dayjs(`${m}-01`);
    return d.isValid() ? d : null;
}
const dayjsToMonth = (d) => (d && d.isValid() ? d.format("YYYY-MM") : "");

const makeEmptyForm = (bus = []) => ({
    month: currentMonth(),
    busUnit: bus.length === 1 ? [bus[0].id] : [],
    brand: "",
    relateTo: "0",   // 0 = Product, 1 = General
    type: "",
    description: "",
})
const emptyValidation = { month: "", busUnit: "", brand: "", type: "" }

const MarketingInput = () => {
    const { id } = useParams();
    const navigate = useNavigate();
    const location = useLocation();
    const [tableData, settableData] = useState([])
    const [brands, setBrands] = useState([])
    const [types, setTypes] = useState([])
    const [bUnits, setBUnits] = useState([])
    const [value, setValue] = useState('1');
    const [loading, setLoading] = useState(true)
    const [accStat, setAccStat] = useState(null);
    const [formData, setFormData] = useState(makeEmptyForm())
    const [original, setoriginal] = useState(makeEmptyForm())
    const [validation, setValidations] = useState(emptyValidation)
    const [filterMonth, setFilterMonth] = useState(currentMonth())
    const [filterBU, setFilterBU] = useState(0)

    const resetValidations = () => setValidations(emptyValidation)

    const decodedId = id ? atob(id) : null;
    usePageTitle("Marketing Input")

    const showAlert = useToast();
    const [confirmationDialog, setConfirmationDialog] = useState({
        open: false, title: "", message: "", onConfirm: null, loading: false,
        confirmText: "Confirm", cancelText: "Cancel", confirmColor: "primary"
    });

    const showConfirmationDialog = (config) => {
        setConfirmationDialog({ ...confirmationDialog, ...config, open: true });
    };

    const closeConfirmationDialog = () => {
        setConfirmationDialog({ ...confirmationDialog, open: false });
    };

    const showSubmitConfirmation = () => {
        if (!validations()) return;
        showConfirmationDialog({
            title: `${decodedId ? "Edit" : "Add"} Marketing Input`,
            message: `Are you sure you want to ${decodedId ? "Edit" : "Add"} this record?`,
            confirmText: decodedId ? "Update" : "Add",
            confirmColor: "primary",
            onConfirm: () => !decodedId ? onSubmit() : onEdit(),
        });
    };

    const showDeleteConfirmation = (row) => {
        showConfirmationDialog({
            title: `Delete Marketing Input`,
            message: `Are you sure you want to delete this record?`,
            confirmText: "Yes",
            confirmColor: "primary",
            onConfirm: () => deleteInput(row),
        });
    };

    /*---------- validations (same rules as the PHP) ---------*/
    const validations = () => {
        let isValid = true;
        const v = { ...emptyValidation }
        if (!formData.month) { v.month = "Please Select Month"; isValid = false; }
        if (!formData.busUnit.length) { v.busUnit = "Please Select Business Unit"; isValid = false; }
        // brand is mandatory only when Related To = Product
        if (formData.relateTo === "0" && !formData.brand) { v.brand = "Please Select Brand"; isValid = false; }
        if (!formData.type) { v.type = "Please Select Type"; isValid = false; }
        setValidations(v)
        return isValid;
    }

    const buildPayload = () => ({
        month: formData.month,
        busUnit: formData.busUnit,
        subcat_id: formData.brand || 0,
        relation_type: formData.relateTo,
        type: formData.type,
        description: formData.description,
    })

    /*---------- add ---------*/
    const onSubmit = async () => {
        try {
            const res = await axios.post("/addMarketingInput", buildPayload())
            if (res?.data?.success) {
                showAlert.success("Marketing Input added successfully")
                setFormData(makeEmptyForm(bUnits));
                fetchTableData();
                resetValidations();
            } else {
                showAlert.error(res?.data?.message)
            }
        } catch (error) {
            if (error?.response?.status === 400) {
                showAlert.error(error?.response?.data?.message || "Validation failed")
            } else {
                console.error(error);
                showAlert.error("Failed to ADD Marketing Input")
            }
        } finally {
            closeConfirmationDialog();
        }
    }

    /*---------- edit ---------*/
    const onEdit = async () => {
        try {
            const res = await axios.post("/updateMarketingInput", { id: decodedId, ...buildPayload() })
            if (res?.data?.success) {
                showAlert.success("Marketing Input Updated successfully")
                setFormData(makeEmptyForm(bUnits));
                setValue('1')
                navigate(`/masters/marketingInput`)
            } else {
                showAlert.error(res?.data?.message)
            }
        } catch (error) {
            if (error?.response?.status === 400) {
                showAlert.error(error?.response?.data?.message || "Validation failed")
            } else {
                console.error(error);
                showAlert.error("Failed to Update Marketing Input")
            }
        } finally {
            closeConfirmationDialog();
            fetchTableData();
        }
    }

    /*---------- delete ---------*/
    const deleteInput = async (row) => {
        const rowId = row?.row?.id
        try {
            const res = await axios.post(`/deleteMarketingInput/${rowId}`);
            if (res?.data?.success) {
                showAlert.success("Successfully Deleted Marketing Input")
                fetchTableData();
            }
        } catch (error) {
            console.error(error);
            showAlert.error("failed to delete")
        } finally {
            closeConfirmationDialog();
        }
    }

    const formDataChange = (field, val) => {
        setFormData((prev) => ({ ...prev, [field]: val }))
    }

    const handleChange = (event, newValue) => setValue(newValue);

    /*---------- table columns ---------*/
    const columns = [
        { field: "index", headerName: "#", filterable: true, sortable: true },
        {
            field: "relation_type",
            headerName: "Related To",
            filterable: true,
            sortable: true,
            renderCell: (row) => (Number(row?.row?.relation_type) === 0 ? "Product" : "General"),
        },
        { field: "market_samp_type", headerName: "Type", filterable: true, sortable: true },
        { field: "sub_name", headerName: "Brand", filterable: true, sortable: true },
        {
            field: "Description", headerName: "Description", filterable: true, sortable: true,
            renderCell: (row) => (
                <div style={{
                    maxWidth: "250px",
                    whiteSpace: "normal",
                    wordBreak: "break-word",
                    overflowWrap: "anywhere",
                    lineHeight: 1.4,
                }}>
                    {row?.row?.Description || ""}
                </div>
            )
        },
        { field: "team_name", headerName: "Business Unit", filterable: true, sortable: true },
        {
            field: "",
            headerName: "Action",
            filterable: true,
            width: 100,
            sortable: true,
            renderCell: (row) => (
                <>
                    {[0, 2].includes(Number(accStat)) && (
                        <IconButton className='updateBtn' size="small" onClick={() => editdata(row)}>
                            <MdOutlineEdit size={15} />
                        </IconButton>
                    )}
                    {[0, 2].includes(Number(accStat)) && (
                        <IconButton className='deleteBtn' size="small" onClick={() => showDeleteConfirmation(row)}>
                            <DeleteIcon fontSize="small" />
                        </IconButton>
                    )}
                </>
            )
        },
    ]

    const editdata = (row) => {
        const encodeId = row?.row?.id
        resetValidations();
        navigate(`/masters/marketingInput/${btoa(encodeId)}`)
    }

    /*---------- fetch data ---------*/
    const fetchTableData = async () => {
        try {
            setLoading(true)
            const res = await axios.post("/marketingInputData", { month: filterMonth, bUnit: filterBU });
            const data = Array.isArray(res?.data?.data) ? res.data.data.map((row, index) => ({
                ...row,
                index: index + 1
            })) : [];
            settableData(data);
            setAccStat(res?.data?.acc_stat ?? null);
            if (res?.data?.acc_stat !== null && res?.data?.acc_stat !== undefined) {
                localStorage.setItem("acc_stat", res?.data?.acc_stat);
            }
        } catch (error) {
            console.error(error);
            settableData([]);
        } finally {
            setLoading(false)
        }
    }

    const fetchBrands = async () => {
        try {
            const res = await axios.post("/brandData");
            setBrands(Array.isArray(res?.data?.data) ? res.data.data : []);
        } catch (error) {
            console.error(error);
            setBrands([]);
        }
    }

    const fetchTypes = async () => {
        try {
            const res = await axios.post("/marketSampTypeData");
            setTypes(Array.isArray(res?.data?.data) ? res.data.data : []);
        } catch (error) {
            console.error(error);
            setTypes([]);
        }
    }

    const fetchBUnits = async () => {
        try {
            const res = await axios.post("/buData");
            setBUnits(Array.isArray(res?.data?.data) ? res.data.data : []);
        } catch (error) {
            console.error(error);
            setBUnits([]);
        }
    }

    const getEditData = async (decodedId) => {
        try {
            const res = await axios.post("/editMarketingInput", { id: decodedId })
            const data = res?.data?.data || [];
            if (data.length > 0) {
                const row = data[0];
                const d = {
                    month: row?.month_val || currentMonth(),
                    busUnit: row?.team_ids ? String(row.team_ids).split(",").map(Number) : [],
                    brand: row?.subcat_id && Number(row.subcat_id) !== 0 ? row.subcat_id : "",
                    relateTo: String(row?.relation_type ?? "0"),
                    type: row?.type && Number(row.type) !== 0 ? row.type : "",
                    description: row?.Description || "",
                };
                setFormData(d);
                setoriginal(d);
            }
        } catch (error) {
            console.error(error);
            showAlert.error("failed to edit")
        }
    }

    useEffect(() => {
        fetchBrands();
        fetchTypes();
        fetchBUnits();
    }, []);

    // list reloads whenever a filter changes (same as PHP .filters change)
    useEffect(() => {
        fetchTableData();
    }, [filterMonth, filterBU]);

    useEffect(() => {
        if (!decodedId) {
            const empty = makeEmptyForm(bUnits);
            setFormData(empty);
            setoriginal(empty)
            resetValidations();
            return;
        }
        setValue('1');
        getEditData(decodedId);
    }, [decodedId, bUnits]);

    const isUnchanged =
        original.month === formData.month &&
        [...original.busUnit].map(Number).sort().join(",") === [...formData.busUnit].map(Number).sort().join(",") &&
        String(original.brand) === String(formData.brand) &&
        String(original.relateTo) === String(formData.relateTo) &&
        String(original.type) === String(formData.type) &&
        (original.description || "").trim() === (formData.description || "").trim();

    return (
        <LocalizationProvider dateAdapter={AdapterDayjs}>
            <Layout breadcrumb={[
                { label: "Home", path: "/" },
                { label: "Master", path: location.pathname },
                { label: "Master Classification", path: location.pathname },
                { label: "Marketing Input" },
            ]}>
                <Box p={2} sx={{ borderRadius: 1 }} display="flex" flexDirection="column" gap={2}>
                    <Box>
                        <h1 className="mainTitle">Marketing Input</h1>
                    </Box>
                    <Box sx={{ backgroundColor: 'white', borderRadius: '6px', minHeight: '30vh', width: { lg: '60%', md: '80%', sm: '90%', xs: '90%' } }}>
                        <TabContext value={value}>
                            {!decodedId ?
                                <Box sx={{ borderBottom: 1, borderColor: 'divider' }}>
                                    <TabList onChange={handleChange} aria-label="marketing input tabs">
                                        <Tab sx={tabStyle} label="ADD NEW" value="1" />
                                        <Tab sx={tabStyle} label="VIEW LIST" value="2" />
                                    </TabList>
                                </Box> :
                                <Typography sx={{ px: 3, mt: 3, color: '#212121', fontSize: '18px' }}>Edit Marketing Input</Typography>
                            }
                            {/*---------------- Add / Edit section--------------- */}
                            <TabPanel value="1">
                                <Box sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
                                    <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap' }}>
                                        <DatePicker
                                            label="Month"
                                            views={['year', 'month']}
                                            openTo="month"
                                            format="MMM YYYY"
                                            value={monthToDayjs(formData.month)}
                                            onChange={(newVal) => formDataChange("month", dayjsToMonth(newVal))}
                                            slotProps={{
                                                textField: {
                                                    size: "small",
                                                    required: true,
                                                    sx: { minWidth: 160 },
                                                    error: !!validation.month,
                                                    helperText: validation.month,
                                                },
                                            }}
                                        />

                                        <FormControl size="small" required sx={{ minWidth: 220, flex: 1 }}>
                                            <InputLabel id="busUnit-label">Business Unit</InputLabel>
                                            <Select
                                                multiple id="busUnit" labelId="busUnit-label"
                                                input={<OutlinedInput label="Business Unit" />}
                                                MenuProps={menuStyle}
                                                value={formData.busUnit}
                                                error={!!validation.busUnit}
                                                onChange={(e) => formDataChange("busUnit", e.target.value)}
                                                renderValue={(selected) =>
                                                    bUnits.filter((b) => selected.includes(b.id)).map((b) => b.bu_name).join(", ")
                                                }
                                            >
                                                {bUnits.map((item) => (
                                                    <MenuItem key={item.id} value={item.id} style={{ fontSize: "11px" }}>
                                                        <Checkbox size="small" checked={formData.busUnit.includes(item.id)} />
                                                        <ListItemText primary={item.bu_name} primaryTypographyProps={{ fontSize: 11 }} />
                                                    </MenuItem>
                                                ))}
                                            </Select>
                                            {validation.busUnit && <span style={{ color: "#d32f2f", fontSize: "9px", padding: "5px 0px 0px 12px" }}>{validation.busUnit}</span>}
                                        </FormControl>
                                    </Box>

                                    <FormControl fullWidth size="small" required={formData.relateTo === "0"}>
                                        <InputLabel id="marketBrand-label">Brand</InputLabel>
                                        <Select id='marketBrand' label="Brand" labelId="marketBrand-label" variant="outlined" MenuProps={menuStyle}
                                            value={formData.brand} error={!!validation.brand}
                                            onChange={(e) => formDataChange("brand", e.target.value)}
                                        >
                                            <MenuItem style={{ fontSize: "11px" }} value="">Select Brand</MenuItem>
                                            {brands?.map((item, index) => (
                                                <MenuItem key={item.id || index} style={{ fontSize: "11px" }} value={item.id}>{item?.sub_name}</MenuItem>
                                            ))}
                                        </Select>
                                        {validation.brand && <span style={{ color: "#d32f2f", fontSize: "9px", padding: "5px 0px 0px 12px" }}>{validation.brand}</span>}
                                    </FormControl>

                                    <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap', alignItems: 'center' }}>
                                        <FormControl>
                                            <FormLabel sx={{ fontSize: '0.85rem' }}>Related To</FormLabel>
                                            <RadioGroup row value={formData.relateTo}
                                                onChange={(e) => {
                                                    formDataChange("relateTo", e.target.value);
                                                    if (e.target.value === "1") setValidations((p) => ({ ...p, brand: "" }));
                                                }}>
                                                <FormControlLabel value="0" control={<Radio size="small" />} label="Product" />
                                                <FormControlLabel value="1" control={<Radio size="small" />} label="General" />
                                            </RadioGroup>
                                        </FormControl>

                                        <FormControl size="small" required sx={{ minWidth: 200, flex: 1 }}>
                                            <InputLabel id="marketType-label">Type</InputLabel>
                                            <Select id='marketType' label="Type" labelId="marketType-label" variant="outlined" MenuProps={menuStyle}
                                                value={formData.type} error={!!validation.type}
                                                onChange={(e) => formDataChange("type", e.target.value)}
                                            >
                                                <MenuItem style={{ fontSize: "11px" }} value="">Select Type</MenuItem>
                                                {types?.map((item, index) => (
                                                    <MenuItem key={item.id || index} style={{ fontSize: "11px" }} value={item.id}>{item?.market_samp_type}</MenuItem>
                                                ))}
                                            </Select>
                                            {validation.type && <span style={{ color: "#d32f2f", fontSize: "9px", padding: "5px 0px 0px 12px" }}>{validation.type}</span>}
                                        </FormControl>
                                    </Box>

                                    <TextField
                                        value={formData.description}
                                        onChange={(e) => {
                                            const onlyText = e.target.value.replace(/[^a-zA-Z0-9_\-\/ ]/g, "").replace(/^\s+/, "");
                                            formDataChange("description", onlyText)
                                        }}
                                        size='small' variant='outlined' label="Description"
                                        multiline minRows={3}
                                    />
                                </Box>
                                {(!decodedId && [0, 1, 2].includes(Number(accStat))) && (
                                    <Button onClick={() => showSubmitConfirmation()} sx={{ mt: 2, textTransform: 'none' }} color="primary" variant='contained'>Create</Button>
                                )}
                                {(decodedId && [0, 2].includes(Number(accStat))) && (
                                    <Button
                                        onClick={() => showSubmitConfirmation()}
                                        sx={{ mt: 2, textTransform: 'none' }}
                                        color="primary"
                                        variant='contained'
                                        disabled={isUnchanged}
                                    >
                                        Update
                                    </Button>
                                )}
                            </TabPanel>

                            {/*---------------- View section--------------- */}
                            <TabPanel value="2" sx={{ padding: 0 }}>
                                <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap', p: 2 }}>
                                    <DatePicker
                                        label="Month"
                                        views={['year', 'month']}
                                        openTo="month"
                                        format="MMM YYYY"
                                        value={monthToDayjs(filterMonth)}
                                        onChange={(newVal) => {
                                            const m = dayjsToMonth(newVal);
                                            if (m) setFilterMonth(m);   // ignore empty/invalid, same as before
                                        }}
                                        slotProps={{ textField: { size: "small" } }}
                                    />
                                    <FormControl size="small" sx={{ minWidth: 200 }}>
                                        <InputLabel id="filterBU-label">Business Unit</InputLabel>
                                        <Select labelId="filterBU-label" label="Business Unit" MenuProps={menuStyle}
                                            value={filterBU} onChange={(e) => setFilterBU(e.target.value)}>
                                            <MenuItem style={{ fontSize: "11px" }} value={0}>All</MenuItem>
                                            {bUnits.map((item) => (
                                                <MenuItem key={item.id} style={{ fontSize: "11px" }} value={item.id}>{item.bu_name}</MenuItem>
                                            ))}
                                        </Select>
                                    </FormControl>
                                </Box>
                                <DataTable columns={columns} data={tableData} loading={loading} />
                            </TabPanel>
                        </TabContext>
                    </Box>
                </Box>
                <ConfirmationDialog
                    open={confirmationDialog.open}
                    onClose={closeConfirmationDialog}
                    onConfirm={confirmationDialog.onConfirm}
                    title={confirmationDialog.title}
                    message={confirmationDialog.message}
                    confirmText={confirmationDialog.confirmText}
                    cancelText={confirmationDialog.cancelText}
                    loading={confirmationDialog.loading}
                    confirmColor={confirmationDialog.confirmColor}
                />
            </Layout>
        </LocalizationProvider>
    )
}

export default MarketingInput