import React, { useEffect, useMemo, useState } from 'react'
import { Box, Typography } from '@mui/material'
import DataTable from '../../utils/dataTable'
import axios from "../../services/api"
import { fmtDate, dayName } from './leaveUtils'

const HolidaysIntranet = () => {
    const [tableData, setTableData] = useState([])
    const [loading, setLoading] = useState(true)

    const fetchData = async () => {
        try {
            setLoading(true)
            const res = await axios.post("/holidaysTab")
            const data = Array.isArray(res?.data?.data) ? res.data.data : []
            // same as PHP: repeated dates show blank date/occasion cells
            let prev = ''
            setTableData(data.map((row, index) => {
                const same = prev === row.hol_date
                prev = row.hol_date
                return { ...row, id: `${row.id}-${row.user_id}-${index}`, same }
            }))
        } catch (error) {
            console.error(error)
            setTableData([])
        } finally { setLoading(false) }
    }

    useEffect(() => { fetchData() }, [])

    const columns = useMemo(() => [
        {
            field: "hol_date", headerName: "Date", filterable: true, sortable: true,
            renderCell: (p) => {
                const r = p?.row ?? p
                if (r.same) return ""
                return <span>{fmtDate(r.hol_date)} <span style={{ color: '#A9A9A9' }}>&nbsp;({dayName(r.hol_date)})</span></span>
            },
        },
        { field: "occasion", headerName: "Occasion", filterable: true, sortable: true, renderCell: (p) => { const r = p?.row ?? p; return r.same ? "" : r.occasion } },
        {
            field: "user_name", headerName: "Applicable", filterable: true, sortable: true,
            renderCell: (p) => { const r = p?.row ?? p; return Number(r.type) === 0 ? "All" : r.user_name },
        },
    ], [])

    return (
        <Box display="flex" flexDirection="column" gap={2} sx={{ width: { lg: '70%', xs: '100%' } }}>
            <Typography sx={{ fontSize: '18px' }}>Holiday List</Typography>
            <DataTable columns={columns} data={tableData} loading={loading} />
        </Box>
    )
}

export default HolidaysIntranet