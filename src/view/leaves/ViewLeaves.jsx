import React, { useEffect, useMemo, useState } from 'react'
import { Box, TextField, Button, Typography } from '@mui/material'
import DataTable from '../../utils/dataTable'
import axios from "../../services/api"
import { firstOfYearISO, todayISO, fmtDate } from './leaveUtils'

const ViewLeaves = () => {
    const [dateFrom, setDateFrom] = useState(firstOfYearISO())
    const [dateTo, setDateTo] = useState(todayISO())
    const [tableData, setTableData] = useState([])
    const [loading, setLoading] = useState(true)
    const [counts, setCounts] = useState(null)

    const fetchData = async () => {
        try {
            setLoading(true)
            const res = await axios.post("/leaveView", { dateFrom, dateTo })
            const data = Array.isArray(res?.data?.data) ? res.data.data : []
            setTableData(data.map((row, index) => ({ ...row, id: `${row.id}-${index}`, index: index + 1 })))
            setCounts((prev) => {
                if (prev) return prev   // PHP: counts are calculated only on the initial load
                let sent = 0, approved = 0, rejected = 0
                data.forEach((r) => { if (r.ap_stat === 'Sent') sent++; else if (r.ap_stat === 'Approved') approved++; else rejected++ })
                return { sent, approved, rejected, any: data.length > 0 }
            })
        } catch (error) {
            console.error(error)
            setTableData([])
        } finally { setLoading(false) }
    }

    useEffect(() => { fetchData() }, [])

    const columns = useMemo(() => [
        { field: "index", headerName: "Sl", filterable: true, sortable: true },
        { field: "ap_dt", headerName: "Applied Date", filterable: true, sortable: true, renderCell: (p) => fmtDate((p?.row ?? p).ap_dt) },
        {
            field: "uname", headerName: "Name", filterable: true, sortable: true,
            renderCell: (p) => { const r = p?.row ?? p; return `${r.uname} (${r.u_typ_name}-${r.loc})` },
        },
        { field: "ltype", headerName: "Type", filterable: true, sortable: true },
        {
            field: "leave_days", headerName: "Details", filterable: true, sortable: true,
            renderCell: (p) => { const r = p?.row ?? p; return `${r.leave_days} day(s) between ${fmtDate(r.start_date)} to ${fmtDate(r.end_date)}` },
        },
        { field: "leave_remark", headerName: "Remarks", filterable: true, sortable: true },
        { field: "ap_stat", headerName: "Status", filterable: true, sortable: true },
    ], [])

    return (
        <Box display="flex" flexDirection="column" gap={2}>
            <Typography sx={{ fontSize: '18px' }}>View Leaves</Typography>
            <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap', alignItems: 'center' }}>
                <TextField type="date" size="small" label="From Date" InputLabelProps={{ shrink: true }}
                    value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
                <TextField type="date" size="small" label="To Date" InputLabelProps={{ shrink: true }}
                    value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
                <Button variant="contained" color="success" sx={{ textTransform: 'none' }} onClick={fetchData}>Search</Button>
            </Box>
            {counts?.any && (
                <Box>
                    <Typography sx={{ fontSize: '18px', display: 'inline-block', mr: 3 }}>Leave history</Typography>
                    <strong style={{ color: '#fb0b0bc4', fontSize: '1.1em' }}>
                        Sent : {counts.sent} &emsp;Approved : {counts.approved} &emsp;Rejected : {counts.rejected}
                    </strong>
                </Box>
            )}
            <DataTable columns={columns} data={tableData} loading={loading} />
        </Box>
    )
}

export default ViewLeaves