import React, { useState, useEffect } from "react";
import Layout from "../../layout";
import {
    Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, IconButton,
    Radio, RadioGroup, Table, TableBody, TableCell, TableHead, TableRow, TextField, Typography,
} from "@mui/material";
import axios from "../../services/api";
import { useNavigate, useParams } from "react-router-dom";
import useToast from "../../utils/useToast";
import ConfirmationDialog from "../../utils/confirmDialog";
import CommonAppSelect from "../../utils/CommonAppSelect";
import usePageTitle from "../../services/usePageTitle";
import { MdOutlineEdit } from "react-icons/md";
import DeleteIcon from "@mui/icons-material/Delete";
import DetailingMapping from "./DetailingMapping";

const INITIAL = { docTypeId: "", buIds: [], rangeId: "", title: "", regIds: [], teamIds: [] };
const TEAMS = [
    { id: 1, name: "Medical Representative" },
    { id: 2, name: "Key Account Manager" },
    { id: 3, name: "Merchandiser" },
];
const errStyle = { color: "#d32f2f", fontSize: "9px", ml: 1 };

/* ---------------- step 2 after a zip upload: pick one html file per folder (PHP: temp_data) ---------------- */
const TempSelect = ({ rows, detId, canEdit, onDone, onBack }) => {
    const showAlert = useToast();
    const groups = [];
    rows.forEach((r) => {
        let g = groups.find((x) => x.main === r.main_folder_name && x.folder === r.folder_name);
        if (!g) { g = { main: r.main_folder_name, folder: r.folder_name, files: [] }; groups.push(g); }
        g.files.push(r);
    });
    const [selected, setSelected] = useState(() => groups.map((g) => String(g.files[0].id)));
    const [confirmOpen, setConfirmOpen] = useState(false);

    const save = async () => {
        try {
            const res = await axios.post("/detailing_sub_add", { det_id: detId, ids: selected.join(",") });
            if (res?.data?.status === 200) {
                showAlert.success("Updated Successfuly");
                onDone();
            } else {
                showAlert.error(res?.data?.message || "Unable to Update");
            }
        } catch (e) {
            console.error(e);
            showAlert.error("Unable to Update. Please Contact Admin!!");
        } finally {
            setConfirmOpen(false);
        }
    };

    return (
        <Box p={2} display="flex" flexDirection="column" gap={2}>
            <Box display="flex" justifyContent="space-between" alignItems="center">
                <h1 className="mainTitle">Detailing Master - Document Previews</h1>
                <Button variant="contained" sx={{ textTransform: "none" }} onClick={onBack}>Back</Button>
            </Box>
            <Box sx={{ backgroundColor: "white", borderRadius: "6px", p: 2 }}>
                <Table size="small">
                    <TableHead>
                        <TableRow>
                            <TableCell>Folder Name</TableCell>
                            <TableCell>Sub Folder Name</TableCell>
                            <TableCell>Files</TableCell>
                        </TableRow>
                    </TableHead>
                    <TableBody>
                        {groups.map((g, i) => (
                            <TableRow key={i}>
                                <TableCell>{g.main}</TableCell>
                                <TableCell>{g.folder}</TableCell>
                                <TableCell>
                                    <RadioGroup row value={selected[i]}
                                        onChange={(e) => setSelected((p) => p.map((v, k) => (k === i ? e.target.value : v)))}>
                                        {g.files.map((f) => (
                                            <FormControlLabel key={f.id} value={String(f.id)} label={f.file_name}
                                                control={<Radio size="small" disabled={g.files.length === 1} />} />
                                        ))}
                                    </RadioGroup>
                                </TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
                {canEdit && (
                    <Button variant="contained" color="success" sx={{ mt: 2, textTransform: "none" }} onClick={() => setConfirmOpen(true)}>Add</Button>
                )}
            </Box>
            <ConfirmationDialog
                open={confirmOpen} onClose={() => setConfirmOpen(false)} onConfirm={save}
                title="Add Sub Data" message="Are you sure you want Add Sub Data?"
                confirmText="Yes" cancelText="Cancel" confirmColor="primary"
            />
        </Box>
    );
};

/* ---------------- the add / edit page (PHP: add_new_detailing) ---------------- */
const AddNewDetailing = () => {
    const { id, popup } = useParams();
    const navigate = useNavigate();
    const showAlert = useToast();
    usePageTitle("Upload Detailing");

    let decodedId = null;
    try { decodedId = id ? atob(id) : null; } catch { decodedId = null; }
    const showPopup = (() => { try { return popup ? atob(popup) === "1" : false; } catch { return false; } })();

    const [types, setTypes] = useState([]);
    const [brands, setBrands] = useState([]);
    const [ranges, setRanges] = useState([]);
    const [regions, setRegions] = useState([]);
    const [accStat, setAccStat] = useState(null);

    const [mode, setMode] = useState("form"); // form | temp
    const [form, setForm] = useState(INITIAL);
    const [errors, setErrors] = useState({});
    const [file, setFile] = useState(null);
    const [fileInfo, setFileInfo] = useState({ error: "", success: "" });
    const [saved, setSaved] = useState({ file_path: "", file_name: "", doc_type_id: 0 });
    const [subs, setSubs] = useState([]);
    const [tempRows, setTempRows] = useState([]);
    const [reloadKey, setReloadKey] = useState(0);
    const [saving, setSaving] = useState(false);

    const [mapOpen, setMapOpen] = useState(false);
    const [fileView, setFileView] = useState({ open: false, url: "" });
    const [previewDlg, setPreviewDlg] = useState({ open: false, subId: 0, file: null, error: "", success: "" });
    const [confirm, setConfirm] = useState({ open: false, title: "", message: "", onConfirm: null });

    const rangeOptions = [{ id: "0", name: "GENERAL" }, ...ranges.map((r) => ({ id: r.id, name: r.sub_name }))];

    useEffect(() => {
        (async () => {
            try {
                const res = await axios.post("/getDetailingMasters");
                setTypes(res?.data?.types || []);
                setBrands(res?.data?.brands || []);
                setRanges(res?.data?.ranges || []);
                setRegions(res?.data?.regions || []);
            } catch (e) { console.error(e); }
        })();
    }, []);

    const openFile = async (filePath, fileName) => {
        try {
            const res = await axios.post("/view_file", { file: filePath, file_path: fileName });
            if (res?.data?.status === 200) setFileView({ open: true, url: res.data.url });
            else showAlert.error("Unable to View");
        } catch (e) {
            console.error(e);
            showAlert.error("Unable to View. Please Contact Admin!!");
        }
    };

    const loadEdit = async () => {
        if (!decodedId) {
            setMode("form"); setForm(INITIAL); setSaved({ file_path: "", file_name: "", doc_type_id: 0 }); setSubs([]);
            return;
        }
        try {
            const res = await axios.post("/getDetailingEdit", { id: decodedId });
            if (res?.data?.mode === "temp") {
                setTempRows(res.data.temp || []);
                setMode("temp");
                return;
            }
            const d = res?.data?.det;
            if (!d) return;
            const team = [];
            if (Number(d.med_stat) === 1) team.push("1");
            if (Number(d.kam_stat) === 1) team.push("2");
            if (Number(d.mer_stat) === 1) team.push("3");
            setForm({
                docTypeId: String(d.doc_type_id),
                buIds: d.cat_id ? String(d.cat_id).split(",") : [],
                rangeId: d.subcat_id === null || d.subcat_id === undefined ? "" : String(d.subcat_id),
                title: d.doc_title || "",
                regIds: d.reg_id ? String(d.reg_id).split(",") : [],
                teamIds: team,
            });
            setSaved({ file_path: d.file_path || "", file_name: d.file_name || "", doc_type_id: Number(d.doc_type_id) });
            setSubs(res.data.subs || []);
            setMode("form");
            if (showPopup && d.file_path) {
                openFile(d.file_path, d.file_name);
                navigate(`/detailing/add_new_detailing/${id}`, { replace: true });
            }
        } catch (e) { console.error(e); }
    };

    useEffect(() => {
        loadEdit();
        setErrors({}); setFile(null); setFileInfo({ error: "", success: "" });
    }, [decodedId, reloadKey]);

    useEffect(() => {
        const stat = localStorage.getItem("acc_stat");
        if (stat !== null) setAccStat(stat);
        (async () => {
            try {
                const res = await axios.post("/getAccStat", { menu_url: "detailing/add_det" });
                const s = res.data?.data?.acc_stat;
                if (s !== null && s !== undefined) { setAccStat(String(s)); localStorage.setItem("acc_stat", s); }
            } catch (e) { console.log(e); }
        })();
    }, []);

    const setField = (name, val) => {
        setForm((p) => ({ ...p, [name]: val }));
        setErrors((p) => ({ ...p, [name]: "" }));
    };

    /* ---------- file validation (detailing.js: #upl_file) ---------- */
    const onFileChange = (e) => {
        const f = e.target.files[0];
        setFileInfo({ error: "", success: "" });
        if (!f) return;
        if (!form.docTypeId) {
            showAlert.error("Please Select Document Type");
            e.target.value = "";
            return;
        }
        const ext = f.name.split(".").pop().toLowerCase();
        const base = f.name.substring(0, f.name.lastIndexOf("."));
        const type = Number(form.docTypeId);
        let error = "";
        if (type === 1 && ext !== "zip") error = "Only .zip files are allowed.";
        else if (type === 2 && ext !== "pdf") error = "Only .pdf files are allowed.";
        else if (type === 3 && !["jpg", "jpeg", "png"].includes(ext)) error = "Only Image files are allowed.";
        else if (!/^[0-9A-Za-z_-]+$/.test(base)) error = "Filename must contain only letters, numbers, underscore (_) and hyphen (-).";
        if (error) {
            setFileInfo({ error, success: "" });
            setFile(null);
            e.target.value = "";
            return;
        }
        setFile(f);
        setFileInfo({ error: "", success: `Uploaded File : ${f.name}` });
    };

    const validate = () => {
        const err = {};
        if (!form.docTypeId) err.docTypeId = "Please Select Type";
        if (form.buIds.length === 0) err.buIds = "Please Select Business Unit";
        if (form.rangeId === "") err.rangeId = "Please Select Range";
        if (!form.title.trim()) err.title = "Please Enter Document Title";
        if (form.regIds.length === 0) err.regIds = "Please Select Region";
        if (form.teamIds.length === 0) err.teamIds = "Please Select Team";
        setErrors(err);
        let ok = Object.keys(err).length === 0;
        if (!file) { setFileInfo((p) => ({ ...p, error: "Please Select file to Upload" })); ok = false; }
        return ok;
    };

    const names = (ids, list, key) =>
        ids.map((i) => list.find((x) => String(x.id) === String(i))?.[key] || "").map((n) => n.replace(/\s+/g, ""));

    const askSave = () => {
        if (!validate()) return;
        setConfirm({
            open: true,
            title: `${decodedId ? "Update" : "Add"} Detailing`,
            message: `Are you sure you want ${decodedId ? "Update" : "Add"} New Detailing?`,
            onConfirm: save,
        });
    };

    const save = async () => {
        try {
            setSaving(true);
            const fd = new FormData();
            fd.append("id", decodedId || 0);
            fd.append("det_doc_type_id", form.docTypeId);
            fd.append("det_bu_id", form.buIds.join(","));
            fd.append("det_bu_name", names(form.buIds, brands, "brand_name").join(","));
            fd.append("det_range_id", form.rangeId);
            fd.append("det_doc_title", form.title.trim());
            fd.append("det_reg_id", form.regIds.join(","));
            fd.append("det_reg_name", names(form.regIds, regions, "reg_name").join(","));
            fd.append("det_team_id", form.teamIds.join(","));
            fd.append("fileInput", file);
            const res = await axios.post("/detailing_add", fd, { headers: { "Content-Type": "multipart/form-data" } });
            if (res?.data?.status === 200) {
                showAlert.success(`Detailing ${decodedId ? "Updated" : "Added"} Successfuly`);
                setTimeout(() => {
                    if (String(res.data.id) === String(decodedId)) setReloadKey((k) => k + 1);
                    else navigate(`/detailing/add_new_detailing/${btoa(String(res.data.id))}`);
                }, 500);
            } else {
                showAlert.error(res?.data?.message || `Unable to ${decodedId ? "Update" : "Add"} Detailing`);
            }
        } catch (e) {
            console.error(e);
            showAlert.error("Unable to save. Please Contact Admin!!");
        } finally {
            setSaving(false);
            setConfirm((p) => ({ ...p, open: false }));
        }
    };

    const deleteDetailing = async () => {
        try {
            const res = await axios.post("/delete_edet", { det_id: decodedId });
            if (res?.data?.status === 200) {
                showAlert.success("Deleted Successfuly");
                navigate("/detailing/add_det");
            } else {
                showAlert.error("Unable to Update");
            }
        } catch (e) {
            console.error(e);
            showAlert.error("Unable to Update. Please Contact Admin!!");
        } finally {
            setConfirm((p) => ({ ...p, open: false }));
        }
    };

    /* ---------- preview images (PHP: Detailing Preview Images) ---------- */
    const onPreviewFile = (e) => {
        const f = e.target.files[0];
        setPreviewDlg((p) => ({ ...p, file: null, error: "", success: "" }));
        if (!f) return;
        const ext = f.name.split(".").pop().toLowerCase();
        const base = f.name.substring(0, f.name.lastIndexOf("."));
        let error = "";
        if (!["jpg", "jpeg", "png"].includes(ext)) error = "Only jpeg / jpg / png files are allowed.";
        else if (!/^[a-z_]+$/.test(base)) error = "Filename must contain only alphabets (no numbers or symbols).";
        if (error) {
            setPreviewDlg((p) => ({ ...p, error }));
            e.target.value = "";
            return;
        }
        setPreviewDlg((p) => ({ ...p, file: f, success: `Uploaded File : ${f.name}` }));
    };

    const uploadPreview = async () => {
        try {
            const fd = new FormData();
            fd.append("sub_id", previewDlg.subId);
            fd.append("fileInput", previewDlg.file);
            const res = await axios.post("/detailing_preview_add", fd, { headers: { "Content-Type": "multipart/form-data" } });
            if (res?.data?.status === 200) {
                showAlert.success("Image Added Successfuly");
                setPreviewDlg({ open: false, subId: 0, file: null, error: "", success: "" });
                setReloadKey((k) => k + 1);
            } else {
                showAlert.error(res?.data?.message || "Unable to Add Image");
            }
        } catch (e) {
            console.error(e);
            showAlert.error("Unable to Add. Please Contact Admin!!");
        } finally {
            setConfirm((p) => ({ ...p, open: false }));
        }
    };

    const askUploadPreview = () => {
        if (!previewDlg.file) {
            setPreviewDlg((p) => ({ ...p, error: "Please Select Image to Upload" }));
            return;
        }
        setConfirm({ open: true, title: "Preview Image", message: "Are you sure you want Add Preview Image?", onConfirm: uploadPreview });
    };

    const deleteSub = async (sub) => {
        try {
            const res = await axios.post("/detailing_sub_delete", { sub_id: sub.id });
            if (res?.data?.status === 200) {
                showAlert.success("Deleted Successfuly");
                setReloadKey((k) => k + 1);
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

    const canEdit = [0, 2].includes(Number(accStat));
    const canAdd = [0, 1, 2].includes(Number(accStat));

    if (mode === "temp") {
        return (
            <Layout breadcrumb={[{ label: "Home", path: "/" }, { label: "Detailing" }, { label: "Document Previews" }]}>
                <TempSelect
                    rows={tempRows} detId={decodedId} canEdit={canEdit}
                    onBack={() => navigate("/detailing/add_det")}
                    onDone={() => setReloadKey((k) => k + 1)}
                />
            </Layout>
        );
    }

    return (
        <Layout breadcrumb={[{ label: "Home", path: "/" }, { label: "Detailing", path: "/detailing/add_det" }, { label: "Upload Detailing" }]}>
            <Box p={2} display="flex" flexDirection="column" gap={2}>
                <Box display="flex" justifyContent="space-between" alignItems="center">
                    <h1 className="mainTitle">Upload Detailing</h1>
                    <Button variant="contained" sx={{ textTransform: "none" }} onClick={() => navigate("/detailing/add_det")}>Back</Button>
                </Box>

                <Box sx={{ backgroundColor: "white", borderRadius: "6px", p: 2 }}>
                    <Box sx={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))", gap: 2 }}>
                        <Box>
                            <CommonAppSelect label="Type" value={form.docTypeId} onChange={(e) => setField("docTypeId", e.target.value)}
                                options={types} valueKey="id" labelKey="doc_name" required error={Boolean(errors.docTypeId)} />
                            {errors.docTypeId && <Typography sx={errStyle}>{errors.docTypeId}</Typography>}
                        </Box>
                        <Box>
                            <CommonAppSelect label="Business Unit" value={form.buIds} onChange={(e) => setField("buIds", e.target.value)}
                                options={brands} multiple valueKey="id" labelKey="brand_name" required error={Boolean(errors.buIds)} />
                            {errors.buIds && <Typography sx={errStyle}>{errors.buIds}</Typography>}
                        </Box>
                        <Box>
                            <CommonAppSelect label="Range" value={form.rangeId} onChange={(e) => setField("rangeId", e.target.value)}
                                options={rangeOptions} valueKey="id" labelKey="name" required error={Boolean(errors.rangeId)} />
                            {errors.rangeId && <Typography sx={errStyle}>{errors.rangeId}</Typography>}
                        </Box>
                        <TextField size="small" label="Title" placeholder="Enter Title" required value={form.title}
                            onChange={(e) => setField("title", e.target.value.replace(/^\s+/, ""))}
                            error={Boolean(errors.title)} helperText={errors.title} />
                        <Box>
                            <CommonAppSelect label="Region" value={form.regIds} onChange={(e) => setField("regIds", e.target.value)}
                                options={regions} multiple valueKey="id" labelKey="reg_name" required error={Boolean(errors.regIds)} />
                            {errors.regIds && <Typography sx={errStyle}>{errors.regIds}</Typography>}
                        </Box>
                        <Box>
                            <CommonAppSelect label="Team" value={form.teamIds} onChange={(e) => setField("teamIds", e.target.value)}
                                options={TEAMS} multiple valueKey="id" labelKey="name" required error={Boolean(errors.teamIds)} />
                            {errors.teamIds && <Typography sx={errStyle}>{errors.teamIds}</Typography>}
                        </Box>
                        <Box>
                            <Button variant="outlined" component="label" sx={{ textTransform: "none" }}>
                                Upload *
                                <input type="file" hidden onChange={onFileChange} />
                            </Button>
                            {saved.file_path && (
                                <Typography component="span" sx={{ ml: 2, fontSize: 13 }}>
                                    <a href={saved.file_path}>Download</a> |{" "}
                                    <a href="#" onClick={(e) => { e.preventDefault(); openFile(saved.file_path, saved.file_name); }}>View</a>
                                </Typography>
                            )}
                            {fileInfo.error && <Typography sx={{ color: "#d32f2f", fontSize: 12 }}>{fileInfo.error}</Typography>}
                            {fileInfo.success && <Typography sx={{ color: "green", fontSize: 12 }}>{fileInfo.success}</Typography>}
                        </Box>
                    </Box>

                    <Box sx={{ display: "flex", gap: 1, mt: 3 }}>
                        {!decodedId && canAdd && (
                            <Button variant="contained" color="success" disabled={saving} sx={{ textTransform: "none" }} onClick={askSave}>Add</Button>
                        )}
                        {decodedId && canEdit && (
                            <>
                                <Button variant="contained" color="warning" disabled={saving} sx={{ textTransform: "none" }} onClick={askSave}>Update</Button>
                                <Button variant="contained" color="success" sx={{ textTransform: "none" }} onClick={() => setMapOpen(true)}>Map</Button>
                                <Button variant="contained" color="error" sx={{ textTransform: "none" }}
                                    onClick={() => setConfirm({
                                        open: true, title: "Delete Detailing",
                                        message: "Are you sure you want Delete this Detailing?", onConfirm: deleteDetailing,
                                    })}>Delete</Button>
                            </>
                        )}
                    </Box>
                </Box>

                {/* preview images - only for the zip (type 1) detailings */}
                {decodedId && saved.doc_type_id === 1 && (
                    <Box sx={{ backgroundColor: "white", borderRadius: "6px", p: 2 }}>
                        <Typography variant="h6" sx={{ mb: 1 }}>Detailing Preview Images</Typography>
                        <Table size="small">
                            <TableHead>
                                <TableRow>
                                    <TableCell>#</TableCell><TableCell>Sub Name</TableCell><TableCell>Folder</TableCell>
                                    <TableCell>File</TableCell><TableCell>Preview Image</TableCell><TableCell />
                                </TableRow>
                            </TableHead>
                            <TableBody>
                                {subs.map((s, i) => (
                                    <TableRow key={s.id}>
                                        <TableCell>{i + 1}</TableCell>
                                        <TableCell>{s.sub_name}</TableCell>
                                        <TableCell>{s.folder_name}</TableCell>
                                        <TableCell>{s.file_name}</TableCell>
                                        <TableCell>{s.sub_img && <img alt="" style={{ height: 50 }} src={s.sub_img} />}</TableCell>
                                        <TableCell align="center">
                                            {canEdit && (
                                                <>
                                                    <IconButton size="small" onClick={() => setPreviewDlg({ open: true, subId: s.id, file: null, error: "", success: "" })}>
                                                        <MdOutlineEdit size={15} />
                                                    </IconButton>
                                                    <IconButton size="small" onClick={() => setConfirm({
                                                        open: true, title: "Delete Sub Data", message: "Are you sure you want Delete Sub Data?",
                                                        onConfirm: () => deleteSub(s),
                                                    })}><DeleteIcon fontSize="small" /></IconButton>
                                                </>
                                            )}
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </Box>
                )}
            </Box>

            {/* upload preview image */}
            <Dialog open={previewDlg.open} onClose={() => setPreviewDlg((p) => ({ ...p, open: false }))} fullWidth maxWidth="sm">
                <DialogTitle>Upload Preview Image</DialogTitle>
                <DialogContent>
                    <Box sx={{ mt: 1 }}>
                        <input type="file" accept="image/*" onChange={onPreviewFile} />
                        {previewDlg.error && <Typography sx={{ color: "#d32f2f", fontSize: 12 }}>{previewDlg.error}</Typography>}
                        {previewDlg.success && <Typography sx={{ color: "green", fontSize: 12 }}>{previewDlg.success}</Typography>}
                    </Box>
                </DialogContent>
                <DialogActions>
                    <Button variant="outlined" onClick={() => setPreviewDlg((p) => ({ ...p, open: false }))}>Close</Button>
                    <Button variant="contained" onClick={askUploadPreview}>Upload</Button>
                </DialogActions>
            </Dialog>

            {/* file viewer */}
            <Dialog open={fileView.open} onClose={() => setFileView({ open: false, url: "" })} fullWidth maxWidth="xl">
                <DialogContent>
                    <iframe title="file" src={fileView.url} style={{ width: "100%", height: "75vh", border: 0 }} />
                </DialogContent>
                <DialogActions>
                    <Button variant="outlined" onClick={() => setFileView({ open: false, url: "" })}>Close</Button>
                </DialogActions>
            </Dialog>

            <DetailingMapping open={mapOpen} detId={decodedId} mode={1} canEdit={canEdit} onClose={() => setMapOpen(false)} />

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
        </Layout>
    );
};

export default AddNewDetailing;