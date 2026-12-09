import React, { useEffect, useState, useMemo } from 'react'
import Layout from '../../layout'
import {
    Box, TextField, Button, IconButton, FormControl, InputLabel, Select, MenuItem, Checkbox, ListItemText, MenuItem as MI
} from '@mui/material'
import DataTable from '../../utils/dataTable'
import axios from "../../services/api"
import { MdOutlineEdit } from 'react-icons/md'
import DeleteIcon from "@mui/icons-material/Delete"
import useToast from "../../utils/useToast"
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import ConfirmationDialog from "../../utils/confirmDialog"
import usePageTitle from '../../services/usePageTitle'
import { todayISO, yearOptions, fmtDate, dayName } from './leaveUtils'

const menuStyle = { PaperProps: { style: { maxHeight: 260 } } }
const formFields = { dt: todayISO(), occasion: "", applicable: 0, emps: [] }
const empKey = (id, type) => `${id}|${type}`
const ALL = '__all__'

// Same screen as PHP leave/holidays: form on top (Year, Date, Occasion, Applicable, Employee) + Holiday List below
const Holidays = () => {
    const { id } = useParams()
    const navigate = useNavigate()
    const location = useLocation()
    const showAlert = useToast()
    usePageTitle("Holidays")

    const decodedId = id ? atob(id) : null

    const [year, setYear] = useState(new Date().getFullYear())
    const [tableData, setTableData] = useState([])
    const [loaded, setLoaded] = useState(false)
    const [loading, setLoading] = useState(true)
    const [employees, setEmployees] = useState([])
    const [formData, setFormData] = useState(formFields)
    const [orgDate, setOrgDate] = useState(todayISO())
    const [occasionErr, setOccasionErr] = useState(false)
    const [deleteRow, setDeleteRow] = useState(null)
    const [deleting, setDeleting] = useState(false)

    const formDataChange = (field, val) => setFormData((prev) => ({ ...prev, [field]: val }))

    /*---------- fetch ---------*/
    const fetchTableData = async (yr = year) => {
        try {
            setLoading(true)
            const res = await axios.post("/getHolidays", { year: yr })
            const data = Array.isArray(res?.data?.data) ? res.data.data : []
            // same grouping as PHP: repeated date -> blank date / occasion / action cells
            let prev = ''
            setTableData(data.map((row, index) => {
                const same = prev === row.hol_date
                prev = row.hol_date
                return { ...row, holId: row.id, id: `${row.id}-${row.user_id}-${row.user_type}-${index}`, same }
            }))
        } catch (error) {
            console.error(error)
            setTableData([])
        } finally {
            setLoaded(true)
            setLoading(false)
        }
    }

    const fetchEmployees = async () => {
        try {
            const res = await axios.post("/getHolidayEmployees")
            setEmployees(Array.isArray(res?.data?.data) ? res.data.data : [])
        } catch (err) { console.log("employee fetch Err", err) }
    }

    // PHP holidays(): editRecords for the clicked holiday (current year first, then other years)
    const getEditData = async (hid) => {
        try {
            let data = []
            for (const y of [new Date().getFullYear(), ...yearOptions()]) {
                const r = await axios.post("/getHolidays", { year: y, id: hid })
                if (Array.isArray(r?.data?.data) && r.data.data.length) { data = r.data.data; break }
            }
            if (data.length) {
                const d0 = String(data[0].hol_date).slice(0, 10)
                setFormData({
                    dt: d0,
                    occasion: data[0].occasion || "",
                    applicable: Number(data[0].type),
                    emps: Number(data[0].type) === 0 ? [] : data.map((r) => empKey(r.user_id, r.user_type)),
                })
                setOrgDate(d0)
                setYear(Number(d0.slice(0, 4)))   // PHP: $yr = year of the holiday
            }
        } catch (error) {
            console.error(error)
            showAlert.error("failed to edit")
        }
    }

    useEffect(() => { fetchEmployees() }, [])
    useEffect(() => { fetchTableData(year) }, [year])
    useEffect(() => {
        if (!decodedId) { setFormData(formFields); setOrgDate(todayISO()); setOccasionErr(false); return }
        getEditData(decodedId)
    }, [decodedId])

    /*---------- employee multiselect (with select all) ---------*/
    const onEmpChange = (e) => {
        const v = e.target.value
        if (v.includes(ALL)) {
            const allKeys = employees.map((x) => empKey(x.id, x.user_type))
            formDataChange("emps", formData.emps.length === allKeys.length ? [] : allKeys)
        } else formDataChange("emps", v)
    }

    /*---------- validation + payload (same checks as PHP) ---------*/
    const validate = () => {
        if (formData.occasion === '') { setOccasionErr(true); return false }
        setOccasionErr(false)
        if (Number(formData.applicable) === 1 && formData.emps.length === 0) {
            showAlert.error("Please select atleast 1 employee")
            return false
        }
        return true
    }

    const buildPayload = () => {
        const sel = formData.emps.map((k) => {
            const [uid, utype] = k.split('|')
            return employees.find((e) => String(e.id) === uid && String(e.user_type) === utype)
        }).filter(Boolean)
        return {
            dt: formData.dt,
            occasion: formData.occasion,
            applicable: Number(formData.applicable),
            empUId: sel.map((e) => e.id),
            empUType: sel.map((e) => e.user_type),
            empName: sel.map((e) => e.name),
        }
    }

    /*---------- Save ---------*/
    const onSave = async () => {
        if (!validate()) return
        try {
            const res = await axios.post("/addHolidays", buildPayload())
            if (res?.data?.status === 400) showAlert.error(res.data.message)
            else {
                showAlert.success(res?.data?.message)
                setFormData(formFields)
                fetchTableData()
            }
        } catch (error) {
            console.error(error)
            showAlert.error("Couldn't proceed, Please contact administrator")
        }
    }

    /*---------- Update ---------*/
    const onUpdate = async () => {
        if (!validate()) return
        try {
            const res = await axios.post("/holidayUpdate", { ...buildPayload(), id: decodedId, orgDate })
            if (res?.data?.status === 400) showAlert.error(res.data.message)
            else {
                showAlert.success(res?.data?.message)
                navigate(`/leave/holidays`)   // PHP: window.location = leaves/holidays
            }
        } catch (error) {
            console.error(error)
            showAlert.error("Couldn't proceed, Please contact administrator")
        }
    }

    /*---------- Delete ---------*/
    const confirmDelete = async () => {
        try {
            setDeleting(true)
            const res = await axios.post("/deleteHoliday", { id: deleteRow.holId, type: deleteRow.type })
            if (res?.data?.success) { showAlert.success(res.data.message); fetchTableData() }
        } catch (error) {
            console.error(error)
            showAlert.error(error?.response?.data?.message || "Couldn't proceed, Please contact administrator")
        } finally { setDeleting(false); setDeleteRow(null) }
    }

    /*---------- columns (same as PHP list) ---------*/
    const columns = useMemo(() => [
        {
            field: "hol_date", headerName: "Date", filterable: true, sortable: true,
            renderCell: (params) => {
                const row = params?.row ?? params
                if (row.same) return ""
                return <span>{fmtDate(row.hol_date)} <span style={{ color: '#A9A9A9' }}>&nbsp;({dayName(row.hol_date)})</span></span>
            },
        },
        { field: "occasion", headerName: "Occasion", filterable: true, sortable: true, renderCell: (p) => { const r = p?.row ?? p; return r.same ? "" : r.occasion } },
        {
            field: "user_name", headerName: "Applicable", filterable: true, sortable: true,
            renderCell: (p) => { const r = p?.row ?? p; return Number(r.type) === 0 ? "All" : r.user_name },
        },
        {
            field: "action", headerName: "Action", filterable: false, sortable: false,
            renderCell: (params) => {
                const row = params?.row ?? params
                if (row.same) return null
                return (
                    <>
                        <IconButton className="updateBtn" size="small" onClick={() => navigate(`/leave/holidays/${btoa(row.holId)}`)}>
                            <MdOutlineEdit size={15} />
                        </IconButton>
                        <IconButton className="deleteBtn" size="small" onClick={() => setDeleteRow(row)}>
                            <DeleteIcon size={15} />
                        </IconButton>
                    </>
                )
            },
        },
    ], [])

    const allSelected = employees.length > 0 && formData.emps.length === employees.length

    return (
        <Layout breadcrumb={[
            { label: "Home", path: "/" },
            { label: "Leave", path: location.pathname },
            { label: "Holidays" },
        ]}>
            <Box p={2} sx={{ borderRadius: 1 }} display="flex" flexDirection="column" gap={2}>
                <Box><h1 className="mainTitle">Holidays</h1></Box>

                {/*---------------- form --------------- */}
                <Box sx={{ backgroundColor: 'white', borderRadius: '6px', p: 2, display: 'flex', gap: 2, flexWrap: 'wrap', alignItems: 'flex-start' }}>
                    <TextField select size="small" label="Year" value={year} sx={{ minWidth: 110 }}
                        onChange={(e) => setYear(e.target.value)}>
                        {yearOptions().map((y) => <MenuItem key={y} value={y}>{y}</MenuItem>)}
                    </TextField>
                    <TextField type="date" size="small" label="Date" InputLabelProps={{ shrink: true }}
                        value={formData.dt} onChange={(e) => formDataChange("dt", e.target.value)} />
                    <TextField size="small" label="Occasion" sx={{ minWidth: 220 }}
                        value={formData.occasion} onChange={(e) => { formDataChange("occasion", e.target.value); setOccasionErr(false) }}
                        error={occasionErr}
                        helperText={occasionErr && <span style={{ color: "red" }}>Fill me</span>} />
                    <FormControl size="small" sx={{ minWidth: 140 }}>
                        <InputLabel id="applabel">Applicable</InputLabel>
                        <Select labelId="applabel" label="Applicable" value={formData.applicable}
                            onChange={(e) => formDataChange("applicable", e.target.value)}>
                            <MenuItem value={0}>All</MenuItem>
                            <MenuItem value={1}>Employee</MenuItem>
                        </Select>
                    </FormControl>
                    {Number(formData.applicable) === 1 && (
                        <FormControl size="small" sx={{ minWidth: 240 }}>
                            <InputLabel id="emplabel">Employee</InputLabel>
                            <Select labelId="emplabel" label="Employee" multiple MenuProps={menuStyle}
                                value={formData.emps} onChange={onEmpChange}
                                renderValue={(sel) => sel.map((k) => employees.find((e) => empKey(e.id, e.user_type) === k)?.name).filter(Boolean).join(", ")}>
                                <MI value={ALL}>
                                    <Checkbox size="small" checked={allSelected} />
                                    <ListItemText primary="Select all" />
                                </MI>
                                {employees.map((e) => (
                                    <MI key={empKey(e.id, e.user_type)} value={empKey(e.id, e.user_type)}>
                                        <Checkbox size="small" checked={formData.emps.includes(empKey(e.id, e.user_type))} />
                                        <ListItemText primary={e.name} />
                                    </MI>
                                ))}
                            </Select>
                        </FormControl>
                    )}
                    <Box sx={{ ml: 'auto' }}>
                        {decodedId
                            ? <Button variant="contained" color="success" sx={{ textTransform: 'none' }} onClick={onUpdate}>Update</Button>
                            : <Button variant="contained" color="success" sx={{ textTransform: 'none' }} onClick={onSave}>Save</Button>}
                    </Box>
                </Box>

                {/*---------------- list --------------- */}
                <Box sx={{ backgroundColor: 'white', borderRadius: '6px', p: 2 }}>
                    <h2 style={{ fontSize: '18px', margin: '0 0 8px' }}>Holiday List</h2>
                    {loaded && tableData.length === 0
                        ? <span>No data available</span>
                        : <DataTable columns={columns} data={tableData} loading={loading} />}
                </Box>
            </Box>

            <ConfirmationDialog
                open={!!deleteRow}
                onClose={() => setDeleteRow(null)}
                onConfirm={confirmDelete}
                title="Confirmation"
                message="Are you sure you want to delete this record?"
                confirmText="OK"
                cancelText="Cancel"
                loading={deleting}
                confirmColor="primary"
            />
        </Layout>
    )
}

export default Holidays