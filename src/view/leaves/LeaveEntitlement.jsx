import React, { useEffect, useState } from 'react'
import Layout from '../../layout'
import {
    Box, Button, MenuItem, TextField, Table, TableBody, TableCell, TableHead, TableRow,
    Checkbox, IconButton, Typography, TableContainer
} from '@mui/material'
import { MdCheck, MdSwapHoriz, MdClose, MdFileUpload } from 'react-icons/md'
import axios from "../../services/api"
import useToast from "../../utils/useToast"
import { useLocation } from 'react-router-dom'
import usePageTitle from '../../services/usePageTitle'
import { yearOptions, fmtDate, onlyNumber } from './leaveUtils'

const numInput = { width: 64, '& input': { textAlign: 'center', padding: '4px 6px', fontSize: '13px' } }

const LeaveEntitlement = () => {
    const location = useLocation()
    const showAlert = useToast()
    usePageTitle("Leave Entitlement")

    const [year, setYear] = useState(new Date().getFullYear())
    const [eType, setEType] = useState('all')
    const [eSubType, setESubType] = useState('all')
    const [subOptions, setSubOptions] = useState([])
    const [rows, setRows] = useState([])
    const [loading, setLoading] = useState(false)

    /*---------- sub type (PHP employeeSubType) ---------*/
    const loadSubTypes = async (pType) => {
        if (pType === 'all' || Number(pType) === 1) { setSubOptions([]); return }
        try {
            const res = await axios.post('/employeeSubType', { pType: Number(pType) })
            setSubOptions(res?.data?.data || [])
        } catch (err) {
            console.error(err)
            showAlert.error("Couldn't proceed, Please contact administrator")
        }
    }

    const onTypeChange = (val) => {
        setEType(val)
        setESubType('all')
        loadSubTypes(val)
    }

    /*---------- load list ---------*/
    const loadData = async () => {
        try {
            setLoading(true)
            const type = (eType === 'all' || Number(eType) === 1) ? 0 : Number(eType)
            const subType = (type === 0 || eSubType === 'all') ? 0 : Number(eSubType)
            const res = await axios.post('/leaveEntitlement', { year, type, subType })
            const data = Array.isArray(res?.data?.data) ? res.data.data : []
            setRows(data.map((r) => {
                const total = (parseFloat(r.cl) || 0) + (parseFloat(r.pl) || 0) + (parseFloat(r.ol) || 0)
                return {
                    ...r,
                    key: `${r.user_type}-${r.id}-${r.sub_type}`,
                    cl: String(parseFloat(r.cl) || 0),
                    pl: String(parseFloat(r.pl) || 0),
                    ol: String(parseFloat(r.ol) || 0),
                    cmnt: r.remark || "",
                    hasEnt: total !== 0,          // PHP: row already entitled -> checkbox + read only
                    editable: total === 0,
                    resigned: Number(r.job_stat) === 1,
                }
            }))
        } catch (err) {
            console.error(err)
            setRows([])
        } finally {
            setLoading(false)
        }
    }

    useEffect(() => { loadData() }, [])

    const updateRow = (key, patch) => setRows((prev) => prev.map((r) => r.key === key ? { ...r, ...patch } : r))
    const rowTotal = (r) => (parseFloat(r.cl) || 0) + (parseFloat(r.pl) || 0) + (parseFloat(r.ol) || 0)

    /*---------- update individual ---------*/
    const saveOne = async (r) => {
        if (rowTotal(r) === 0) { showAlert.error("Please entitle the leaves"); return }
        try {
            const res = await axios.post('/approveLeaveEntitle', {
                uid: r.id, leId: r.le_id || 0, uType: r.user_type, yr: year,
                cl: r.cl, pl: r.pl, ol: r.ol, cmnt: r.cmnt,
            })
            if (res?.data?.success) { showAlert.success(res.data.message); loadData() }
            else showAlert.error(res?.data?.message)
        } catch (err) {
            console.error(err)
            showAlert.error(err?.response?.data?.message || "Couldn't proceed, Please contact administrator")
        }
    }

    /*---------- update mass ---------*/
    const saveAll = async () => {
        try {
            const payload = rows.map((r) => ({
                uid: r.id, leId: r.le_id || '', uType: r.user_type,
                cl: r.cl, pl: r.pl, ol: r.ol, cmnt: r.cmnt, lTot: rowTotal(r),
            }))
            const res = await axios.post('/approveGroupLeaveEntitle', { yr: year, rows: payload })
            if (res?.data?.success) { showAlert.success(res.data.message); loadData() }
            else showAlert.error(res?.data?.message)
        } catch (err) {
            console.error(err)
            showAlert.error(err?.response?.data?.message || "Couldn't proceed, Please contact administrator")
        }
    }

    const joinIcon = (r) => {
        const noDate = !r.join_date || r.join_date === "0000-00-00"
        if (Number(r.job_stat) === 1) return noDate ? null : <MdClose size={14} />
        if (noDate) return null
        return r.join_date > `${new Date().getFullYear()}-01-01` ? <MdSwapHoriz size={14} /> : <MdCheck size={14} />
    }

    return (
        <Layout breadcrumb={[
            { label: "Home", path: "/" },
            { label: "Leave", path: location.pathname },
            { label: "Leave Entitlement" },
        ]}>
            <Box p={2} display="flex" flexDirection="column" gap={2}>
                <h1 className="mainTitle">Leave Entitled</h1>

                {/*---------- filters ---------*/}
                <Box sx={{ backgroundColor: 'white', borderRadius: '6px', p: 2, display: 'flex', gap: 2, flexWrap: 'wrap', alignItems: 'center' }}>
                    <TextField select size="small" label="Year" value={year} sx={{ minWidth: 120 }}
                        onChange={(e) => setYear(e.target.value)}>
                        {yearOptions().map((y) => <MenuItem key={y} value={y}>{y}</MenuItem>)}
                    </TextField>
                    <TextField select size="small" label="Employee Type" value={eType} sx={{ minWidth: 180 }}
                        onChange={(e) => onTypeChange(e.target.value)}>
                        <MenuItem value="all">All</MenuItem>
                        <MenuItem value="1">Management</MenuItem>
                        <MenuItem value="10">Office Staff</MenuItem>
                        <MenuItem value="11">Field Staff</MenuItem>
                    </TextField>
                    {subOptions.length > 0 && (
                        <TextField select size="small" label="Sub Type" value={eSubType} sx={{ minWidth: 180 }}
                            onChange={(e) => setESubType(e.target.value)}>
                            {subOptions.map((o) => <MenuItem key={o.value} value={o.value}>{o.label}</MenuItem>)}
                        </TextField>
                    )}
                    <Button variant="contained" color="success" sx={{ textTransform: 'none', ml: 'auto' }} onClick={loadData}>Load</Button>
                </Box>

                {/*---------- table ---------*/}
                <Box sx={{ backgroundColor: 'white', borderRadius: '6px', p: 2 }}>
                    <Typography sx={{ fontSize: '18px', mb: 1 }}>Leaves Entitled</Typography>
                    {rows.length === 0 ? (
                        <span>{loading ? "Loading..." : "No data available"}</span>
                    ) : (
                        <>
                            <TableContainer>
                                <Table size="small">
                                    <TableHead>
                                        <TableRow>
                                            <TableCell sx={{ width: '15%' }}>Name</TableCell>
                                            <TableCell align="center">Date of Join</TableCell>
                                            <TableCell align="center">CL</TableCell>
                                            <TableCell align="center">PL</TableCell>
                                            <TableCell align="center">Others</TableCell>
                                            <TableCell align="center">Total</TableCell>
                                            <TableCell align="center">Comments</TableCell>
                                            <TableCell align="center">Status</TableCell>
                                            <TableCell align="center">Action</TableCell>
                                        </TableRow>
                                    </TableHead>
                                    <TableBody>
                                        {rows.map((r) => {
                                            const disabled = r.resigned
                                            const readOnly = !r.editable
                                            const total = rowTotal(r)
                                            return (
                                                <TableRow key={r.key} sx={r.resigned ? { color: 'red', '& td': { color: 'red' } } : {}}>
                                                    <TableCell>
                                                        {r.hasEnt && (
                                                            <Checkbox size="small" disabled={disabled} checked={!!r.editable}
                                                                onChange={(e) => updateRow(r.key, { editable: e.target.checked })} />
                                                        )}
                                                        <span style={{ fontSize: '1.1em' }}>{r.uname}</span><br />
                                                        <span style={{ color: '#A9A9A9', marginLeft: r.hasEnt ? 38 : 0 }}>({r.u_typ_name})</span>
                                                    </TableCell>
                                                    <TableCell align="center">
                                                        {fmtDate(r.join_date)} &nbsp;{joinIcon(r)}
                                                    </TableCell>
                                                    {['cl', 'pl', 'ol'].map((f) => (
                                                        <TableCell align="center" key={f}>
                                                            <TextField size="small" sx={numInput} value={r[f]} disabled={disabled}
                                                                InputProps={{ readOnly }}
                                                                onChange={(e) => updateRow(r.key, { [f]: onlyNumber(e.target.value) })} />
                                                        </TableCell>
                                                    ))}
                                                    <TableCell align="center"><b>{Number(total.toFixed(2))}</b></TableCell>
                                                    <TableCell align="center">
                                                        <TextField size="small" value={r.cmnt} disabled={disabled}
                                                            InputProps={{ readOnly }}
                                                            onChange={(e) => updateRow(r.key, { cmnt: e.target.value })} />
                                                    </TableCell>
                                                    <TableCell align="center">{r.stat}</TableCell>
                                                    <TableCell align="center">
                                                        {!r.resigned && r.hasEnt && (
                                                            <IconButton size="small" onClick={() => saveOne(r)}>
                                                                <MdFileUpload size={16} />
                                                            </IconButton>
                                                        )}
                                                    </TableCell>
                                                </TableRow>
                                            )
                                        })}
                                    </TableBody>
                                </Table>
                            </TableContainer>
                            <Button variant="contained" color="warning" sx={{ mt: 2, textTransform: 'none' }} onClick={saveAll}>Update</Button>
                        </>
                    )}
                </Box>
            </Box>
        </Layout>
    )
}

export default LeaveEntitlement