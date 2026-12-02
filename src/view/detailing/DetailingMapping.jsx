import React, { useEffect, useState } from "react";
import {
    Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, FormControl, IconButton,
    InputLabel, MenuItem, Select, Table, TableBody, TableCell, TableHead, TableRow,
} from "@mui/material";
import axios from "../../services/api";
import useToast from "../../utils/useToast";
import ConfirmationDialog from "../../utils/confirmDialog";
import { MdOutlineEdit } from "react-icons/md";
import DeleteIcon from "@mui/icons-material/Delete";

const EMPTY = { catId: "", subId: "", repFormId: "", sortId: "" };
const menuStyle = { PaperProps: { style: { maxHeight: 200 } } };

const DetailingMapping = ({ open, onClose, detId, mode = 1, canEdit = true, onChanged }) => {
    const showAlert = useToast();
    const [cats, setCats] = useState([]);
    const [repForms, setRepForms] = useState([]);
    const [maps, setMaps] = useState([]);
    const [subCats, setSubCats] = useState([]);
    const [sortOptions, setSortOptions] = useState([]);
    const [form, setForm] = useState(EMPTY);
    const [mapId, setMapId] = useState(0);
    const [errors, setErrors] = useState({});
    const [confirm, setConfirm] = useState({ open: false, title: "", message: "", onConfirm: null });

    const clearForm = () => {
        setForm(EMPTY); setMapId(0); setErrors({}); setSubCats([]); setSortOptions([]);
    };

    const loadAll = async () => {
        try {
            const res = await axios.post("/getDocMapData", { det_id: detId, mode });
            setCats(res?.data?.categories || []);
            setRepForms(res?.data?.repForms || []);
            setMaps(res?.data?.maps || []);
        } catch (e) { console.error(e); }
    };

    useEffect(() => {
        if (open && detId) { clearForm(); loadAll(); }
    }, [open, detId]);

    const fetchSubs = async (catId) => {
        try {
            const res = await axios.post("/getDocSubByCat", { doc_cat_id: catId });
            setSubCats(Array.isArray(res?.data?.data) ? res.data.data : []);
        } catch { setSubCats([]); }
    };

    const fetchSort = async (subId, repFormId) => {
        if (!subId) { setSortOptions([]); return; }
        try {
            const res = await axios.post("/getMapOrder", { map_sub_cat_id: subId, map_rep_form_id: repFormId || 0 });
            setSortOptions(Array.isArray(res?.data?.data) ? res.data.data : []);
        } catch { setSortOptions([]); }
    };

    const changeCat = (v) => {
        setForm((p) => ({ ...EMPTY, catId: v, repFormId: p.repFormId }));
        setErrors((p) => ({ ...p, catId: "" }));
        setSortOptions([]);
        if (v) fetchSubs(v); else setSubCats([]);
    };
    const changeSub = (v) => {
        setForm((p) => ({ ...p, subId: v, sortId: "" }));
        setErrors((p) => ({ ...p, subId: "" }));
        fetchSort(v, form.repFormId);
    };
    const changeRep = (v) => {
        setForm((p) => ({ ...p, repFormId: v, sortId: "" }));
        fetchSort(form.subId, v);
    };

    const editRow = async (m) => {
        setMapId(m.map_id);
        setForm({
            catId: String(m.doc_cat_id),
            subId: String(m.doc_cat_sub_id),
            repFormId: m.rep_form_id ? String(m.rep_form_id) : "",
            sortId: String(m.map_id),
        });
        await fetchSubs(m.doc_cat_id);
        await fetchSort(m.doc_cat_sub_id, m.rep_form_id);
    };

    const submit = async () => {
        try {
            const res = await axios.post("/detailing_mapping", {
                hidden_det_id: detId,
                hidden_map_id: mapId,
                map_cat_id: form.catId,
                map_sub_cat_id: form.subId,
                map_rep_form_id: mode === 1 ? form.repFormId || 0 : 0,
                map_sort_id: form.sortId || 0,
            });
            if (res?.data?.status === 200) {
                showAlert.success("Mapped Successfuly");
                clearForm();
                await loadAll();
                onChanged && onChanged();
            } else {
                showAlert.error(res?.data?.message || "Unable to Map");
            }
        } catch (e) {
            console.error(e);
            showAlert.error("Unable to Map. Please Contact Admin!!");
        } finally {
            setConfirm((p) => ({ ...p, open: false }));
        }
    };

    const askSubmit = () => {
        const err = {};
        if (!form.catId) err.catId = true;
        if (!form.subId) err.subId = true;
        setErrors(err);
        if (Object.keys(err).length) return;
        setConfirm({
            open: true, title: "Mapping",
            message: `Are you sure you want ${mapId > 0 ? "Update" : "Add"} Mapping?`,
            onConfirm: submit,
        });
    };

    const deleteMap = async (m) => {
        try {
            const res = await axios.post("/detailing_map_delete", { sub_id: m.map_id });
            if (res?.data?.status === 200) {
                showAlert.success("Deleted Successfuly");
                await loadAll();
                onChanged && onChanged();
            } else {
                showAlert.error("Unable to Delete");
            }
        } catch (e) {
            console.error(e);
            showAlert.error("Unable to Delete. Please Contact Admin!!");
        } finally {
            setConfirm((p) => ({ ...p, open: false }));
        }
    };

    return (
        <>
            <Dialog open={!!open} onClose={onClose} fullWidth maxWidth="lg">
                <DialogTitle>Document Detailing Mapping</DialogTitle>
                <DialogContent>
                    {canEdit && (
                        <Box sx={{ display: "flex", gap: 2, flexWrap: "wrap", mt: 1, mb: 2 }}>
                            <FormControl size="small" sx={{ minWidth: 220 }} required error={!!errors.catId}>
                                <InputLabel id="mapCat">Document Category</InputLabel>
                                <Select labelId="mapCat" label="Document Category" value={form.catId} MenuProps={menuStyle}
                                    onChange={(e) => changeCat(e.target.value)}>
                                    <MenuItem style={{ fontSize: "11px" }} value="">Select Document Category</MenuItem>
                                    {cats.map((c) => <MenuItem key={c.id} value={String(c.id)}>{c.doc_cat_name}</MenuItem>)}
                                </Select>
                            </FormControl>
                            <FormControl size="small" sx={{ minWidth: 220 }} required error={!!errors.subId}>
                                <InputLabel id="mapSub">Document Sub Category</InputLabel>
                                <Select labelId="mapSub" label="Document Sub Category" value={form.subId} MenuProps={menuStyle}
                                    onChange={(e) => changeSub(e.target.value)}>
                                    <MenuItem style={{ fontSize: "11px" }} value="">Select Document Sub Category</MenuItem>
                                    {subCats.map((s) => <MenuItem key={s.id} value={String(s.id)}>{s.doc_sub_name}</MenuItem>)}
                                </Select>
                            </FormControl>
                            {mode === 1 && (
                                <FormControl size="small" sx={{ minWidth: 220 }}>
                                    <InputLabel id="mapRep">Report Form</InputLabel>
                                    <Select labelId="mapRep" label="Report Form" value={form.repFormId} MenuProps={menuStyle}
                                        onChange={(e) => changeRep(e.target.value)}>
                                        <MenuItem style={{ fontSize: "11px" }} value="">Select Report Form</MenuItem>
                                        {repForms.map((r) => <MenuItem key={r.Id} value={String(r.Id)}>{r.rep_desc}</MenuItem>)}
                                    </Select>
                                </FormControl>
                            )}
                            <FormControl size="small" sx={{ minWidth: 220 }}>
                                <InputLabel id="mapSort">Sorting Order</InputLabel>
                                <Select labelId="mapSort" label="Sorting Order" value={form.sortId} MenuProps={menuStyle}
                                    onChange={(e) => setForm((p) => ({ ...p, sortId: e.target.value }))}>
                                    <MenuItem style={{ fontSize: "11px" }} value="">Sorting Order</MenuItem>
                                    {sortOptions.map((o) => (
                                        <MenuItem key={o.id} value={String(o.id)}>{o.doc_title || o.doc_sub_name}</MenuItem>
                                    ))}
                                </Select>
                            </FormControl>
                            <Box sx={{ display: "flex", gap: 1 }}>
                                <Button variant="contained" color={mapId > 0 ? "warning" : "success"} sx={{ textTransform: "none" }} onClick={askSubmit}>
                                    {mapId > 0 ? "Update" : "Add"}
                                </Button>
                                {mapId > 0 && (
                                    <Button variant="contained" color="error" sx={{ textTransform: "none" }} onClick={clearForm}>Clear</Button>
                                )}
                            </Box>
                        </Box>
                    )}

                    <Table size="small">
                        <TableHead>
                            <TableRow>
                                <TableCell>Category</TableCell>
                                <TableCell>Sub Category</TableCell>
                                {mode === 1 && <TableCell>Report Form</TableCell>}
                                <TableCell />
                            </TableRow>
                        </TableHead>
                        <TableBody>
                            {maps.map((m) => (
                                <TableRow key={m.map_id}>
                                    <TableCell>{m.doc_cat_name}</TableCell>
                                    <TableCell>{m.doc_sub_name}</TableCell>
                                    {mode === 1 && <TableCell>{m.rep_desc}</TableCell>}
                                    <TableCell align="center">
                                        {canEdit && (
                                            <>
                                                <IconButton size="small" onClick={() => editRow(m)}><MdOutlineEdit size={15} /></IconButton>
                                                <IconButton size="small" onClick={() => setConfirm({
                                                    open: true, title: "Delete Mapping", message: "Are you sure you want Delete Mapping?",
                                                    onConfirm: () => deleteMap(m),
                                                })}><DeleteIcon fontSize="small" /></IconButton>
                                            </>
                                        )}
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </DialogContent>
                <DialogActions>
                    <Button variant="outlined" onClick={onClose}>Close</Button>
                </DialogActions>
            </Dialog>
            <ConfirmationDialog
                open={confirm.open}
                onClose={() => setConfirm((p) => ({ ...p, open: false }))}
                onConfirm={confirm.onConfirm}
                title={confirm.title}
                message={confirm.message}
                confirmText="Yes"
                cancelText="Cancel"
                confirmColor="primary"
            />
        </>
    );
};

export default DetailingMapping;