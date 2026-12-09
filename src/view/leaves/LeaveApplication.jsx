import React, { useEffect, useState } from 'react'
import Layout from '../../layout'
import { Box, TextField, Button, MenuItem, Typography } from '@mui/material'
import Tab from '@mui/material/Tab'
import TabContext from '@mui/lab/TabContext'
import TabList from '@mui/lab/TabList'
import axios from "../../services/api"
import useToast from "../../utils/useToast"
import { useLocation } from 'react-router-dom'
import ConfirmationDialog from "../../utils/confirmDialog"
import usePageTitle from '../../services/usePageTitle'
import { todayISO, daysInclusive, yearOptions } from './leaveUtils'
import ViewLeaves from './ViewLeaves'
import HolidaysIntranet from './HolidaysIntranet'
import LeaveApprovals from './LeaveApprovals'
import MyAttendance from './MyAttendance'

const tabStyle = { fontWeight: 600, fontSize: '1rem', textTransform: 'none' }
const panelTitle = { fontSize: '18px', mb: 1 }
const row = { display: 'flex', justifyContent: 'space-between', py: 0.8, borderBottom: '1px solid #eee' }
const fl = (v) => parseFloat(v) || 0   // PHP floatval

const Panel = ({ show, children }) => <Box sx={{ display: show ? 'block' : 'none', p: 2 }}>{children}</Box>

const LeaveApplication = () => {
    const location = useLocation()
    const showAlert = useToast()
    usePageTitle("Intranet")

    // PHP tab order: My Attendance (active), Leave Application, Leave History, Holiday List, Approvals
    const [value, setValue] = useState('1')
    const [leaveData, setLeaveData] = useState(null)
    const currYear = new Date().getFullYear()

    const [yr, setYr] = useState(currYear)
    const [sDate, setSDate] = useState(todayISO())
    const [eDate, setEDate] = useState(todayISO())
    const [lType, setLType] = useState(0)
    const [dayType, setDayType] = useState(0)
    const [remark, setRemark] = useState("")
    const [duration, setDuration] = useState("")
    const [errorMessage, setErrorMessage] = useState("")
    const [errField, setErrField] = useState("")
    const [confirmOpen, setConfirmOpen] = useState(false)
    const [applying, setApplying] = useState(false)

    /*---------- details + entitlement (PHP leaveApplication) ---------*/
    const fetchLeaveData = async () => {
        try {
            const res = await axios.post("/getLeaveBalance")
            const data = Array.isArray(res?.data?.data) ? res.data.data : []
            setLeaveData(data[0] || null)
        } catch (err) { console.error(err) }
    }
    useEffect(() => { fetchLeaveData() }, [])

    const d = leaveData
    const eName = d?.uname || '', eDesig = d?.desiganation || '', eType = d?.u_typ_name || '', eLoc = d?.loc || ''
    const cl = d?.cl || '', pl = d?.pl || '', ol = d?.ol || ''
    // NOTE: kept exactly as the PHP view: PL / OL balance are only picked when cl_bal is truthy
    //       ($plBalance = cl_bal ? pl_bal : ''). To fix the PHP bug use d?.pl_bal / d?.ol_bal directly.
    const clBalance = d?.cl_bal ? d.cl_bal : ''
    const plBalance = d?.cl_bal ? d.pl_bal : ''
    const olBalance = d?.cl_bal ? d.ol_bal : ''

    /*---------- balance shown for the selected leave type ---------*/
    const leaveBalance = Number(lType) === 0 ? fl(clBalance) : Number(lType) === 1 ? fl(plBalance) : Number(lType) === 2 ? fl(olBalance) : 0

    /*---------- calculateDuration() ---------*/
    const calculateDuration = async () => {
        const diff = daysInclusive(sDate, eDate) - 1          // moment diff in days
        let durCalc
        if (Number(dayType) === 0) durCalc = diff + 1
        else if (Number(dayType) === 3) durCalc = diff
        else durCalc = diff + 0.5
        try {
            const res = await axios.post("/leaveDurationCheck", { sDate, eDate })
            let calc = durCalc - (Number(res?.data?.weekOffs) || 0)
            if (calc < 0) calc = 0
            setDuration(String(calc))
        } catch (err) {
            console.error(err)
            showAlert.error("Couldn't proceed, Please contact administrator")
        }
    }
    useEffect(() => { calculateDuration() }, [sDate, eDate, dayType])

    /*---------- Apply click (same order of checks as PHP) ---------*/
    const onApply = async () => {
        setErrField("")
        if (parseFloat(duration) < 0.5) { setErrField("sdt"); setErrorMessage("Invalid date selected"); return }
        if (currYear !== Number(yr)) { setErrField("yr"); setErrorMessage("Invalid year selected"); return }
        if (new Date(eDate) < new Date(sDate)) { setErrField("edt"); setErrorMessage("Invalid date selected"); return }

        const dur = parseFloat(duration)
        const t = Number(lType)
        if ((t === 1 && dur > fl(plBalance)) || (t === 0 && dur > fl(clBalance)) || (t === 2 && dur > fl(olBalance))) {
            setErrField("duration"); setErrorMessage("No sufficient leave balance"); return
        }
        setErrorMessage("")

        //Validation on leave type
        try {
            const res = await axios.post("/leaveCheck", { sDate, eDate, dayType })
            if (res?.data?.status === 200) {
                setErrorMessage("")
                setConfirmOpen(true)
            }
            if (res?.data?.status === 400) setErrorMessage(res.data.message)
        } catch (err) {
            console.error(err)
            showAlert.error("Couldn't proceed, Please contact administrator")
        }
    }

    /*---------- confirmed -> addLeaveApplication ---------*/
    const applyLeave = async () => {
        try {
            setApplying(true)
            const res = await axios.post("/addLeaveApplication", {
                cy: yr, lType, sDate, eDate, dayType, remark, duration,
            })
            if (res?.data?.status === 400) showAlert.error(res.data.message)
            else { showAlert.success(res?.data?.message); fetchLeaveData() }
        } catch (err) {
            console.error(err)
            showAlert.error("Couldn't proceed, Please contact administrator")
        } finally { setApplying(false); setConfirmOpen(false) }
    }

    const bad = (f) => errField === f

    return (
        <Layout breadcrumb={[
            { label: "Home", path: "/" },
            { label: "Intranet", path: location.pathname },
            { label: "Leave" },
        ]}>
            <Box p={2} display="flex" flexDirection="column" gap={2}>
                <Box><h1 className="mainTitle">Intranet</h1></Box>
                <Box sx={{ backgroundColor: 'white', borderRadius: '6px', minHeight: '30vh' }}>
                    <TabContext value={value}>
                        <Box sx={{ borderBottom: 1, borderColor: 'divider' }}>
                            <TabList onChange={(e, v) => setValue(v)} variant="scrollable">
                                <Tab sx={tabStyle} label="My Attendance" value="1" />
                                <Tab sx={tabStyle} label="Leave Application" value="2" />
                                <Tab sx={tabStyle} label="Leave History" value="3" />
                                <Tab sx={tabStyle} label="Holiday List" value="4" />
                                <Tab sx={tabStyle} label="Approvals" value="5" />
                            </TabList>
                        </Box>
                    </TabContext>

                    {/* tabs stay mounted (PHP loads each tab once) */}
                    <Panel show={value === '1'}><MyAttendance /></Panel>

                    {/*---------------- Leave Application --------------- */}
                    <Panel show={value === '2'}>
                        <Box sx={{ display: 'flex', gap: 4, flexWrap: 'wrap', alignItems: 'flex-start' }}>
                            {/* left : details + entitled */}
                            <Box sx={{ flex: '1 1 320px', maxWidth: 420, display: 'flex', flexDirection: 'column', gap: 2 }}>
                                <Box sx={{ border: '1px solid #e0e0e0', borderRadius: 1, p: 2 }}>
                                    <Typography sx={panelTitle}>Details</Typography>
                                    <Box sx={row}><span>Name</span><span>{eName}</span></Box>
                                    <Box sx={row}><span>Designation</span><span>{eDesig}</span></Box>
                                    <Box sx={row}><span>Type</span><span>{eType}</span></Box>
                                    <Box sx={row}><span>Location</span><span>{eLoc}</span></Box>
                                </Box>
                                <Box sx={{ border: '1px solid #e0e0e0', borderRadius: 1, p: 2 }}>
                                    <Typography sx={panelTitle}>Leaves Entitled</Typography>
                                    <Box sx={{ ...row, fontWeight: 600 }}><span style={{ width: '33%' }}>Type</span><span style={{ width: '33%' }}>Entitled</span><span style={{ width: '33%' }}>Balance</span></Box>
                                    <Box sx={row}><span style={{ width: '33%' }}>Pl</span><span style={{ width: '33%' }}>{fl(pl)}</span><span style={{ width: '33%' }}>{fl(plBalance)}</span></Box>
                                    <Box sx={row}><span style={{ width: '33%' }}>CL</span><span style={{ width: '33%' }}>{fl(cl)}</span><span style={{ width: '33%' }}>{fl(clBalance)}</span></Box>
                                    <Box sx={row}><span style={{ width: '33%' }}>OL</span><span style={{ width: '33%' }}>{fl(ol)}</span><span style={{ width: '33%' }}>{fl(olBalance)}</span></Box>
                                </Box>
                            </Box>

                            {/* right : leave application */}
                            <Box sx={{ flex: '2 1 480px', border: '1px solid #e0e0e0', borderRadius: 1, p: 2 }}>
                                <Typography sx={panelTitle}>Leave application</Typography>
                                <Box sx={{ color: 'red', minHeight: 20, mb: 1 }}>{errorMessage}</Box>
                                <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'repeat(3, 1fr)' }, gap: 2 }}>
                                    <TextField select size="small" label="Year" value={yr} error={bad("yr")}
                                        onChange={(e) => setYr(e.target.value)}>
                                        {yearOptions().map((y) => <MenuItem key={y} value={y}>{y}</MenuItem>)}
                                    </TextField>
                                    <TextField type="date" size="small" label="Start Date" InputLabelProps={{ shrink: true }}
                                        value={sDate} error={bad("sdt")} onChange={(e) => setSDate(e.target.value)} />
                                    <TextField type="date" size="small" label="End Date" InputLabelProps={{ shrink: true }}
                                        value={eDate} error={bad("edt")} onChange={(e) => setEDate(e.target.value)} />

                                    <TextField select size="small" label="Leave Type" value={lType}
                                        onChange={(e) => setLType(e.target.value)}>
                                        <MenuItem value={0}>CL</MenuItem>
                                        <MenuItem value={1}>PL</MenuItem>
                                        <MenuItem value={2}>OL</MenuItem>
                                        <MenuItem value={3}>Comp Off</MenuItem>
                                    </TextField>
                                    <TextField size="small" label="Balance" value={leaveBalance}
                                        InputProps={{ readOnly: true, style: { fontWeight: 'bold' } }} />
                                    <TextField size="small" label="Duration" value={duration} error={bad("duration")}
                                        InputProps={{ readOnly: true, style: { fontWeight: 'bold' } }} />
                                </Box>
                                <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' }, gap: 2, mt: 2 }}>
                                    <TextField select size="small" label="Apply For" value={dayType}
                                        onChange={(e) => setDayType(e.target.value)}>
                                        <MenuItem value={0}>Full Day</MenuItem>
                                        <MenuItem value={1}>Apply Half day off on Start Date</MenuItem>
                                        <MenuItem value={2}>Apply Half day off on End Date</MenuItem>
                                        <MenuItem value={3}>Apply Half day off on Start and End Date</MenuItem>
                                    </TextField>
                                    <TextField size="small" label="Remarks" value={remark}
                                        onChange={(e) => setRemark(e.target.value)} />
                                </Box>
                                <Box sx={{ display: 'flex', justifyContent: 'flex-end', mt: 2 }}>
                                    <Button variant="contained" color="success" sx={{ textTransform: 'none' }} onClick={onApply}>Apply</Button>
                                </Box>
                            </Box>
                        </Box>
                    </Panel>

                    <Panel show={value === '3'}><ViewLeaves /></Panel>
                    <Panel show={value === '4'}><HolidaysIntranet /></Panel>
                    <Panel show={value === '5'}><LeaveApprovals /></Panel>
                </Box>
            </Box>

            <ConfirmationDialog
                open={confirmOpen}
                onClose={() => setConfirmOpen(false)}
                onConfirm={applyLeave}
                title="Confirmation"
                message="Are you sure you want to apply for leave?"
                confirmText="OK"
                cancelText="Cancel"
                loading={applying}
                confirmColor="primary"
            />
        </Layout>
    )
}

export default LeaveApplication