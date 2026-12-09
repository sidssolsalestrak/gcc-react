import React, { useEffect, useMemo, useState } from 'react'
import {
    Box, Typography, IconButton, Dialog, DialogTitle, DialogContent, DialogActions, TextField, Button
} from '@mui/material'
import { MdCheck, MdClose } from 'react-icons/md'
import DataTable from '../../utils/dataTable'
import axios from "../../services/api"
import useToast from "../../utils/useToast"
import ConfirmationDialog from "../../utils/confirmDialog"
import { fmtDate } from './leaveUtils'

const statColor = { Rejected: '#dd191d', Approved: '#79e725' }

const LeaveApprovals = () => {
    const showAlert = useToast()
    const [tableData, setTableData] = useState([])
    const [loading, setLoading] = useState(true)
    const [pending, setPending] = useState(0)

    const [approveId, setApproveId] = useState(null)       // approve confirmation
    const [approving, setApproving] = useState(false)
    const [rejectId, setRejectId] = useState(null)         // reject remark prompt
    const [rejectRemark, setRejectRemark] = useState("")
    const [rejectErr, setRejectErr] = useState("")

    const fetchData = async () => {
        try {
            setLoading(true)
            const res = await axios.post("/leaveApproval")
            const data = Array.isArray(res?.data?.data) ? res.data.data : []
            setPending(data.filter((r) => r.ap_stat === 'Sent').length)   // PHP: counted once, not updated after approve / reject
            setTableData(data.map((row, index) => ({ ...row, id: row.lbal_id, index: index + 1 })))
        } catch (error) {
            console.error(error)
            setTableData([])
        } finally { setLoading(false) }
    }

    useEffect(() => { fetchData() }, [])

    // PHP setLeave
    const setLeave = async (id, actiontype, remark) => {
        try {
            const res = await axios.post("/setLeave", { id, actiontype, remark })
            if (res?.data?.status === 400) showAlert.error(res.data.message)
            else {
                showAlert.success(res.data.message)
                // update the row in place (same as PHP: status text changes, action buttons removed)
                setTableData((prev) => prev.map((r) =>
                    r.lbal_id === id ? { ...r, ap_stat: res.data.setStat === 1 ? 'Approved' : 'Rejected' } : r))
            }
        } catch (error) {
            console.error(error)
            showAlert.error("Couldn't proceed, Please contact administrator")
        }
    }

    const confirmApprove = async () => {
        setApproving(true)
        await setLeave(approveId, 1, '')
        setApproving(false)
        setApproveId(null)
    }

    const confirmReject = async () => {
        if (!rejectRemark.trim()) { setRejectErr("Please enter the remark"); return }
        await setLeave(rejectId, 2, rejectRemark.trim())
        setRejectId(null)
        setRejectRemark("")
        setRejectErr("")
    }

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
        {
            field: "ap_stat", headerName: "Status", filterable: true, sortable: true,
            renderCell: (p) => { const r = p?.row ?? p; return <span style={{ color: statColor[r.ap_stat] || '#6e6363' }}>{r.ap_stat}</span> },
        },
        {
            field: "action", headerName: "Action", filterable: false, sortable: false,
            renderCell: (p) => {
                const r = p?.row ?? p
                if (r.ap_stat !== 'Sent') return null
                return (
                    <>
                        <IconButton size="small" color="primary" onClick={() => setApproveId(r.lbal_id)}><MdCheck size={16} /></IconButton>
                        <IconButton size="small" color="error" onClick={() => setRejectId(r.lbal_id)}><MdClose size={16} /></IconButton>
                    </>
                )
            },
        },
    ], [])

    return (
        <Box display="flex" flexDirection="column" gap={2}>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <Typography sx={{ fontSize: '18px' }}>Leave Requests</Typography>
                <strong style={{ color: '#fb0b0bc4', fontSize: '1.1em' }}>Approval pending : {pending}</strong>
            </Box>
            <DataTable columns={columns} data={tableData} loading={loading} />

            <ConfirmationDialog
                open={approveId !== null}
                onClose={() => setApproveId(null)}
                onConfirm={confirmApprove}
                title="Confirm"
                message="Do you want to approve?"
                confirmText="Approve"
                cancelText="Cancel"
                loading={approving}
                confirmColor="primary"
            />

            <Dialog open={rejectId !== null} onClose={() => { setRejectId(null); setRejectErr("") }} fullWidth maxWidth="xs">
                <DialogTitle>Reject remark</DialogTitle>
                <DialogContent>
                    <TextField autoFocus fullWidth size="small" sx={{ mt: 1 }} placeholder="Enter reject remark"
                        value={rejectRemark} error={!!rejectErr}
                        onChange={(e) => { setRejectRemark(e.target.value); setRejectErr("") }}
                        helperText={rejectErr && <span style={{ color: "#d32f2f", fontSize: "11px" }}>{rejectErr}</span>} />
                </DialogContent>
                <DialogActions>
                    <Button color="error" variant="contained" sx={{ textTransform: 'none' }} onClick={confirmReject}>Reject</Button>
                    <Button variant="contained" sx={{ textTransform: 'none' }} onClick={() => { setRejectId(null); setRejectErr("") }}>Cancel</Button>
                </DialogActions>
            </Dialog>
        </Box>
    )
}

export default LeaveApprovals