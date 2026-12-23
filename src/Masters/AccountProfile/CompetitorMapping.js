import { useState, useEffect } from "react";
import Layout from "../../layout";
import {
    TextField, Box, Typography, Button, Tabs, Tab,
    IconButton, FormControl, InputLabel, Select, MenuItem, Autocomplete
} from "@mui/material";
import api from "../../services/api";
import useToast from "../../utils/useToast";
import { useNavigate, useParams, useLocation } from "react-router-dom";
import DataTable from "../../utils/dataTable";
import ConfirmationDialog from "../../utils/confirmDialog";
import DeleteIcon from "@mui/icons-material/Delete";
import { MdOutlineEdit } from "react-icons/md";
import { getMasterPanel } from "../../services/masterPanelService";
import usePageTitle from '../../services/usePageTitle'

const menuStyle = {
    PaperProps: {
        style: {
            maxHeight: 200
        }
    }
}

const errStyle = { color: "#d32f2f", fontSize: "9px", padding: "5px 0px 0px 12px" }

export default function CompetitorMappingMaster() {

    const { editMapId } = useParams()
    const decodedEditMapId = editMapId !== undefined && editMapId !== null ? Number(atob(editMapId)) : null
    const toast = useToast()
    const navigate = useNavigate()
    const location = useLocation()

    const [tabValue, setTabValue] = useState(1)
    const [rangeId, setRangeId] = useState("")
    const [productId, setProductId] = useState("")
    const [compName, setCompName] = useState("")
    const [hdnCompName, setHdnCompName] = useState("")
    const [original, setOriginal] = useState({ rangeId: "", productId: "", compName: "" })

    const [rangeOption, setRangeOption] = useState([])
    const [productOption, setProductOption] = useState([])
    const [allMapData, setAllMapData] = useState([])
    const [loading, setLoading] = useState(true)
    const [modifyLoading, setModifyLoading] = useState(false)
    const [accStat, setAccStat] = useState(null)

    const [errors, setErrors] = useState({ range: "", product: "", comp: "" })
    const invalidCharsRegex = /[^a-zA-Z0-9_/ -]/;
    const invalidCharsGlobal = /[^a-zA-Z0-9_/ -]/g;

    const [confirmationDialog, setConfirmationDialog] = useState({
        open: false, title: "", message: "", onConfirm: null,
        confirmText: "Confirm", cancelText: "Cancel", confirmColor: "primary"
    })
    const [masterPanel, setMasterPanel] = useState({});

    const pageLabel = masterPanel["COMPMAP"] || "Competitor Mapping";
    const rangeLabel = masterPanel["PRANGE"] || "Product Range";
    const productLabel = masterPanel["PRODUCT"] || "Product";
    const compLabel = masterPanel["COMP"] || "Competitor";
    usePageTitle(pageLabel)

    useEffect(() => {
        const loadMasterPanel = async () => {
            const data = await getMasterPanel();
            setMasterPanel(data);
        };
        loadMasterPanel();
    }, []);

    useEffect(() => {
        fetchAllMap()
        fetchRangeData()
    // eslint-disable-next-line
    }, [])

    useEffect(() => {
        if (!rangeId) {
            setProductOption([])
            return
        }
        let active = true
        const loadProducts = async () => {
            try {
                let response = await api.post("/getProductData", { range_id: rangeId })
                if (active) {
                    setProductOption(Array.isArray(response.data.data) ? response.data.data : [])
                }
            } catch (err) {
                console.log("product fetch Err", err)
            }
        }
        loadProducts()
        return () => { active = false }
    }, [rangeId])

    useEffect(() => {
        if (!decodedEditMapId) {
            resetFields()
            setTabValue(1)
            return
        }
        collectEditData(decodedEditMapId)
    // eslint-disable-next-line
    }, [decodedEditMapId])

    const resetFields = () => {
        setRangeId(""); setProductId(""); setCompName(""); setHdnCompName("")
        setOriginal({ rangeId: "", productId: "", compName: "" })
        setErrors({ range: "", product: "", comp: "" })
    }

    const storeAccStat = (response) => {
        setAccStat(response?.data?.acc_stat ?? null)
        if (response?.data?.acc_stat !== null && response?.data?.acc_stat !== undefined) {
            localStorage.setItem("acc_stat", response?.data?.acc_stat)
        }
    }

    const fetchRangeData = async () => {
        try {
            let response = await api.post("/getRangeData")
            setRangeOption(Array.isArray(response.data.data) ? response.data.data : [])
        } catch (err) {
            console.log("range fetch Err", err)
        }
    }

    const fetchAllMap = async () => {
        try {
            let response = await api.post("/readCompetitorMapping", { map_id: null })
            let data = Array.isArray(response.data.data) ? response.data.data : []
            setAllMapData(data.map((item, index) => ({
                ...item,
                si_no: index + 1
            })))
            storeAccStat(response)
        } catch (err) {
            console.log("fetchAllMap error", err)
        } finally {
            setLoading(false)
        }
    }

    const collectEditData = async (id) => {
        try {
            let response = await api.post("/readCompetitorMapping", { map_id: id })
            let data = response.data.data[0]
            const r = data.subcat_id ? data.subcat_id : ""
            const p = data.prod_id ? data.prod_id : ""
            const c = data.comp_name || ""
            setRangeId(r)
            setProductId(p)
            setCompName(c)
            setHdnCompName(c)
            setOriginal({ rangeId: r, productId: p, compName: c })
            setErrors({ range: "", product: "", comp: "" })
            setTabValue(0)
            storeAccStat(response)
        } catch (err) {
            console.log("collectEditData error", err)
        }
    }

    const validateFields = () => {
        const newErrors = { range: "", product: "", comp: "" }
        let isValid = true

        if (!rangeId) {
            newErrors.range = `The ${rangeLabel} field is required.`
            isValid = false
        }
        if (!productId) {
            newErrors.product = `The ${productLabel} field is required.`
            isValid = false
        }
        if (!compName || compName.trim() === "") {
            newErrors.comp = `The ${compLabel} field is required.`
            isValid = false
        } else if (invalidCharsRegex.test(compName)) {
            newErrors.comp = "Only letters, numbers, underscore, hyphen, forward slash and spaces are allowed"
            isValid = false
        }

        setErrors(newErrors)
        if (!isValid) toast.error("Please fix all mandatory fields")
        return isValid
    }

    const handleSubmit = async () => {
        try {
            setModifyLoading(true)
            const payload = {
                range_id: Number(rangeId) || 0,
                product_id: Number(productId) || 0,
                comp_name: compName.trim()
            }

            if (decodedEditMapId) {
                let check = hdnCompName.toLowerCase().trim() === compName.toLowerCase().trim() ? 0 : 1
                let response = await api.post("/competitorMappingUpdate", { id: decodedEditMapId, ...payload, check })
                if (response.data.success) {
                    toast.success(response.data.message)
                    fetchAllMap()
                    navigate('/masters/compMap')
                } else {
                    toast.error(response.data.message || "Update Failed")
                }
            } else {
                let response = await api.post("/competitorMappingCreate", payload)
                if (response.data.success) {
                    toast.success(response.data.message)
                    resetFields()
                    fetchAllMap()
                    setTabValue(1)
                } else {
                    toast.error(response.data.message)
                }
            }
        } catch (err) {
            console.log(err)
            toast.error("Something went wrong Try again!!")
        } finally {
            setModifyLoading(false)
            closeConfirmationDialog()
        }
    }

    const handleEdit = (id) => {
        navigate(`/masters/compMap/${btoa(id)}`)
    }

    const handleDelete = async (id) => {
        setModifyLoading(true)
        try {
            let response = await api.post("/deleteCompetitorMapping", { id })
            if (response.data.code === 1) {
                toast.success(response.data.message)
            } else {
                toast.error(response.data.message)
            }
            fetchAllMap()
        } catch (err) {
            console.log("deleteCompetitorMapping error", err)
            toast.error("Something went wrong Try again!!")
        } finally {
            closeConfirmationDialog()
            setModifyLoading(false)
        }
    }

    const showConfirmationDialog = (config) => {
        setConfirmationDialog(prev => ({ ...prev, ...config, open: true }))
    }

    const closeConfirmationDialog = () => {
        setConfirmationDialog(prev => ({ ...prev, open: false }))
    }

    const showSubmitConfirmation = () => {
        showConfirmationDialog({
            title: `${decodedEditMapId ? "Edit" : "Add"} ${pageLabel}`,
            message: `Are you sure you want to ${decodedEditMapId ? "Edit" : "Add"} this record?`,
            confirmText: decodedEditMapId ? "Update" : "Add",
            confirmColor: "primary",
            onConfirm: () => handleSubmit()
        })
    }

    const showDeleteConfirmation = (id) => {
        showConfirmationDialog({
            title: "Confirmation",
            message: "Are you sure you want to delete this record?",
            confirmText: "OK",
            cancelText: "Close",
            confirmColor: "primary",
            onConfirm: () => handleDelete(id)
        })
    }

    const isUnchanged =
        original.compName.toLowerCase().trim() === compName.toLowerCase().trim() &&
        String(original.rangeId ?? "") === String(rangeId ?? "") &&
        String(original.productId ?? "") === String(productId ?? "")

    const columns = [
        { field: "si_no", headerName: "#", filterable: true, sortable: true },
        { field: "brand_name", headerName: rangeLabel, filterable: true, sortable: true },
        { field: "product_name", headerName: productLabel, filterable: true, sortable: true },
        { field: "comp_name", headerName: compLabel, filterable: true, sortable: true },
        {
            field: "action", headerName: "Action", filterable: false,
            renderCell: (row) => (
                <>
                    {[0, 2].includes(Number(accStat)) &&
                        <IconButton className='updateBtn' size="small" onClick={() => handleEdit(row.row.mapID)}>
                            <MdOutlineEdit size={15} />
                        </IconButton>}
                    {[0, 2].includes(Number(accStat)) &&
                        <IconButton className='deleteBtn' size="small" onClick={() => showDeleteConfirmation(row.row.mapID)}>
                            <DeleteIcon size={15} />
                        </IconButton>}
                </>
            )
        }
    ]

    return (
        <Layout
            breadcrumb={[
                { label: "Home", path: "/" },
                { label: "Masters", path: "/masters/compMap" },
                 { label: "Account Profile", path: "/masters/compMap" },
                { label: pageLabel, path: location.pathname },
            ]}>
            <Box
                p={2}
                sx={{ borderRadius: 1 }}
                display="flex"
                flexDirection="column"
                gap={2}
            >
                <Box>
                    <h1 className="mainTitle">{pageLabel}</h1>
                </Box>

                <Box sx={{ backgroundColor: 'white', borderRadius: '6px', minHeight: '30vh', width: { lg: '60%', md: '80%', sm: '90%', xs: '90%' } }}>
                    {!decodedEditMapId ?
                        <Box sx={{ borderBottom: 1, borderColor: 'divider', px: 3, mt: 1 }}>
                            <Tabs value={tabValue} onChange={(e, val) => setTabValue(val)}>
                                <Tab sx={{ fontWeight: 600, fontSize: '1.1rem' }} label="ADD NEW" />
                                <Tab sx={{ fontWeight: 600, fontSize: '1.1rem' }} label="VIEW LIST" />
                            </Tabs>
                        </Box> :
                        <Typography sx={{ px: 3, mt: 3, color: '#212121', fontSize: '18px' }}>Edit {pageLabel} Details</Typography>
                    }

                    {tabValue === 0 && (
                        <Box sx={{ p: 3, display: 'flex', flexDirection: 'column', gap: 3, width: '90%' }}>
                            <FormControl fullWidth size="small" required>
                                <InputLabel id="rangelabel">{rangeLabel}</InputLabel>
                                <Select
                                    labelId="rangelabel"
                                    label={rangeLabel}
                                    MenuProps={menuStyle}
                                    value={rangeId || ""}
                                    error={!!errors.range}
                                    onChange={(e) => {
                                        setRangeId(e.target.value)
                                        setProductId("")
                                        setErrors(prev => ({ ...prev, range: "", product: "" }))
                                    }}
                                >
                                    <MenuItem style={{ fontSize: "11px" }} value="">Select {rangeLabel}</MenuItem>
                                    {rangeOption.map((val) => (
                                        <MenuItem style={{ fontSize: "11px" }} value={val.id} key={val.id}>{val.sub_name}</MenuItem>
                                    ))}
                                </Select>
                                {errors.range && <span style={errStyle}>{errors.range}</span>}
                            </FormControl>

                            <Autocomplete
                                size="small"
                                options={productOption}
                                getOptionLabel={(option) => option?.prod_name || ""}
                                isOptionEqualToValue={(option, val) => String(option.id) === String(val.id)}
                                value={productOption.find((p) => String(p.id) === String(productId)) || null}
                                onChange={(e, newValue) => {
                                    setProductId(newValue ? newValue.id : "")
                                    if (errors.product) setErrors(prev => ({ ...prev, product: "" }))
                                }}
                                renderInput={(params) => (
                                    <TextField
                                        {...params}
                                        label={productLabel}
                                        placeholder={`Select ${productLabel}`}
                                        required
                                        error={!!errors.product}
                                        helperText={errors.product ? <span style={{ color: "#d32f2f", fontSize: "9px" }}>{errors.product}</span> : ""}
                                    />
                                )}
                            />

                            <TextField
                                label={compLabel}
                                size="small"
                                placeholder={`Enter ${compLabel}`}
                                value={compName}
                                onChange={(e) => {
                                    setCompName(e.target.value.replace(invalidCharsGlobal, "").replace(/^\s+/, ""))
                                    if (errors.comp) setErrors(prev => ({ ...prev, comp: "" }))
                                }}
                                error={!!errors.comp}
                                required
                                helperText={errors.comp ? errors.comp : ""}
                            />

                            {!decodedEditMapId && [0, 1, 2].includes(Number(accStat)) &&
                                <Button
                                    variant="contained"
                                    sx={{ width: '2rem', textTransform: 'none' }}
                                    onClick={() => { if (validateFields()) showSubmitConfirmation() }}
                                >
                                    Submit
                                </Button>
                            }
                            {decodedEditMapId && [0, 2].includes(Number(accStat)) &&
                                <Button
                                    variant="contained"
                                    sx={{ width: '2rem', textTransform: 'none' }}
                                    disabled={isUnchanged}
                                    onClick={() => { if (validateFields()) showSubmitConfirmation() }}
                                >
                                    Update
                                </Button>}
                        </Box>
                    )}

                    {tabValue === 1 && (
                        <Box sx={{ p: 0 }}>
                            <DataTable columns={columns} data={allMapData} loading={loading} />
                        </Box>
                    )}
                </Box>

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
    )
}