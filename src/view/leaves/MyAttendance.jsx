import React, { useMemo, useState } from 'react'
import {
    Box, TextField, Button, MenuItem, Typography, IconButton, Dialog, DialogTitle, DialogContent, Chip
} from '@mui/material'
import { MdCheck } from 'react-icons/md'
import DataTable from '../../utils/dataTable'
import axios from "../../services/api"
import useToast from "../../utils/useToast"
import { currentMonthISO, DAYS } from './leaveUtils'

const LEGEND = [
    ["Week Off", "#90a4ae"], ["Present", "#8bc34a"], ["Not Worked", "#e84e40"],
    ["Holiday", "#03a9f4"], ["Leave", "#ffc107"], ["Holiday Leave", "#6610f2"],
]

const MyAttendance = () => {
    const showAlert = useToast()
    const [month, setMonth] = useState(currentMonthISO())
    const [empType, setEmpType] = useState('all')
    const [tableData, setTableData] = useState([])
    const [loaded, setLoaded] = useState(false)
    const [loading, setLoading] = useState(false)

    const [calOpen, setCalOpen] = useState(false)
    const [calUser, setCalUser] = useState(null)
    const [events, setEvents] = useState([])

    // PHP myAttendanceLoad
    const loadData = async () => {
        try {
            setLoading(true)
            const res = await axios.post("/myAttendanceLoad", { month, type: empType })
            const data = Array.isArray(res?.data?.data) ? res.data.data : []
            setTableData(data.map((r, i) => ({ ...r, uid: r.id, id: `${r.user_type}-${r.id}-${i}` })))
            setLoaded(true)
        } catch (error) {
            console.error(error)
            setTableData([])
            showAlert.error("Couldn't proceed, Please contact administrator")
        } finally { setLoading(false) }
    }

    // PHP getMonthlyAttendance (calendar)
    const openCalendar = async (row) => {
        try {
            const res = await axios.post("/getMonthlyAttendance", { month, userId: row.uid, userType: row.user_type })
            setEvents(Array.isArray(res?.data?.calendarData) ? res.data.calendarData : [])
            setCalUser(row)
            setCalOpen(true)
        } catch (error) {
            console.error(error)
            showAlert.error("Couldn't proceed, Please contact administrator")
        }
    }

    const columns = useMemo(() => [
        {
            field: "uname", headerName: "Name", filterable: true, sortable: true,
            renderCell: (p) => {
                const r = p?.row ?? p
                return <span><span style={{ fontSize: '1.1em' }}>{r.uname}</span><br /><span style={{ color: '#A9A9A9' }}>({r.u_typ_name})</span></span>
            },
        },
        { field: "worked", headerName: "Worked", filterable: true, sortable: true },
        { field: "holidays", headerName: "Holidays", filterable: true, sortable: true },
        { field: "ldays", headerName: "Leave", filterable: true, sortable: true },
        { field: "weekoff", headerName: "Weekoff", filterable: true, sortable: true },
        {
            field: "action", headerName: "Action", filterable: false, sortable: false,
            renderCell: (p) => {
                const r = p?.row ?? p
                return <IconButton size="small" color="primary" onClick={() => openCalendar(r)}><MdCheck size={16} /></IconButton>
            },
        },
    ], [month])

    /*---------- calendar grid ---------*/
    const calendar = useMemo(() => {
        const [y, m] = month.split('-').map(Number)
        const firstDow = new Date(y, m - 1, 1).getDay()
        const total = new Date(y, m, 0).getDate()
        const byDate = {}
        events.forEach((e) => { (byDate[e.start] = byDate[e.start] || []).push(e) })
        const cells = []
        for (let i = 0; i < firstDow; i++) cells.push(null)
        for (let d = 1; d <= total; d++) {
            const ds = `${month}-${String(d).padStart(2, '0')}`
            cells.push({ d, ev: byDate[ds] || [] })
        }
        return cells
    }, [events, month])

    return (
        <Box display="flex" flexDirection="column" gap={2}>
            <Typography sx={{ fontSize: '18px' }}>My attendance</Typography>
            <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap', alignItems: 'center' }}>
                <TextField type="month" size="small" label="Month" InputLabelProps={{ shrink: true }}
                    value={month} onChange={(e) => setMonth(e.target.value)} />
                <TextField select size="small" label="Employee Type" value={empType} sx={{ minWidth: 180 }}
                    onChange={(e) => setEmpType(e.target.value)}>
                    <MenuItem value="all">All</MenuItem>
                    <MenuItem value="1">Management</MenuItem>
                    <MenuItem value="10">Office Staff</MenuItem>
                    <MenuItem value="11">Field Staff</MenuItem>
                </TextField>
                <Button variant="contained" color="success" sx={{ textTransform: 'none' }} onClick={loadData}>Load</Button>
            </Box>

            {loaded && (
                <>
                    <Typography sx={{ fontSize: '18px' }}>Attendance</Typography>
                    <DataTable columns={columns} data={tableData} loading={loading} />
                </>
            )}

            <Dialog open={calOpen} onClose={() => setCalOpen(false)} fullWidth maxWidth="md">
                <DialogTitle>Attendance{calUser ? ` - ${calUser.uname} (${calUser.u_typ_name})` : ''}</DialogTitle>
                <DialogContent>
                    <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', mb: 2 }}>
                        {LEGEND.map(([l, c]) => (
                            <Chip key={l} size="small" label={l} sx={{ backgroundColor: c, color: '#fff' }} />
                        ))}
                    </Box>
                    <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '4px' }}>
                        {DAYS.map((d) => (
                            <Box key={d} sx={{ background: '#fcf8e3', textAlign: 'center', p: '5px', fontSize: 12 }}>{d.slice(0, 3)}</Box>
                        ))}
                        {calendar.map((c, i) => (
                            <Box key={i} sx={{ minHeight: 70, border: c ? '1px solid #eee' : 'none', p: '4px', fontSize: 12 }}>
                                {c && (
                                    <>
                                        <div style={{ color: '#888' }}>{c.d}</div>
                                        {c.ev.map((e, j) => (
                                            <span key={j} style={{
                                                display: 'inline-block', background: e.color, color: '#fff',
                                                borderRadius: 3, padding: '1px 6px', marginTop: 2, marginRight: 2, fontSize: 11
                                            }}>{e.title}</span>
                                        ))}
                                    </>
                                )}
                            </Box>
                        ))}
                    </Box>
                </DialogContent>
            </Dialog>
        </Box>
    )
}

export default MyAttendance