import React, { useState, useEffect, useMemo } from "react";
import Layout from "../../layout";
import {
    Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, FormControl, IconButton,
    InputLabel, Menu, MenuItem, Select, TextField, Typography,
} from "@mui/material";
import MoreVertIcon from "@mui/icons-material/MoreVert";
import AddIcon from "@mui/icons-material/Add";
import RemoveIcon from "@mui/icons-material/Remove";
import VisibilityIcon from "@mui/icons-material/Visibility";
import { MdOutlineEdit } from "react-icons/md";
import axios from "../../services/api";
import { useNavigate, useParams } from "react-router-dom";
import useToast from "../../utils/useToast";
import ConfirmationDialog from "../../utils/confirmDialog";
import usePageTitle from "../../services/usePageTitle";

// row colours per depth: 0 = group, 1 = range, 2.. = sub ranges (same as the PHP css)
const DEPTH_COLORS = ["#e6e6e6", "#CAEDFB", "#FBE2D5", "#C1F0C8", "#e6daed"];
const DOC_COLOR = "#e1e1e1";
const MAX_DEPTH = 4; // group + range + 3 sub levels

const safeDecode = (v) => { try { return v ? atob(v) : "0"; } catch { return "0"; } };

// PHP: levels = [group, ...doc_sub_name.split("|")], documents hang on the last level
const buildTree = (rows) => {
    const tree = [];
    rows.forEach((r) => {
        const sub = String(r.doc_sub_name || "").split("|").map((s) => s.trim()).filter(Boolean);
        const names = [String(r.doc_name || "").trim(), ...sub];
        let level = tree;
        names.forEach((name, i) => {
            let node = level.find((n) => n.name === name);
            if (!node) {
                const path = names.slice(1, i + 1);
                node = {
                    key: `${r.doc_id}|${path.join("|")}`, name, depth: i, catId: r.doc_id,
                    path, color: i === 1 ? r.subcat_color : null, children: [], docs: [],
                };
                level.push(node);
            }
            if (i === names.length - 1 && r.det_id) node.docs.push(r);
            level = node.children;
        });
    });
    return tree;
};

const EDetailing = () => {
    const { bu, userType } = useParams();
    const navigate = useNavigate();
    const showAlert = useToast();
    usePageTitle("Upload Detailing");

    const buParam = safeDecode(bu);
    const userTypeParam = safeDecode(userType);

    const [brands, setBrands] = useState([]);
    const [userTypes, setUserTypes] = useState([]);
    const [buId, setBuId] = useState(buParam);
    const [utId, setUtId] = useState(userTypeParam);
    const [rows, setRows] = useState([]);
    const [loading, setLoading] = useState(true);
    const [accStat, setAccStat] = useState(null);
    const [open, setOpen] = useState(() => new Set());
    const [menu, setMenu] = useState({ el: null, node: null });
    const [nameDlg, setNameDlg] = useState({ open: false });
    const [nameErr, setNameErr] = useState("");
    const [fileView, setFileView] = useState({ open: false, url: "" });
    const [confirm, setConfirm] = useState({ open: false, title: "", message: "", onConfirm: null });

    const canAdd = [0, 1, 2].includes(Number(accStat));
    const canModify = [0, 2].includes(Number(accStat));
    const tree = useMemo(() => buildTree(rows), [rows]);

    const applyAccStat = (stat) => {
        if (stat !== null && stat !== undefined) {
            setAccStat(String(stat));
            localStorage.setItem("acc_stat", stat);
        }
    };

    const loadTree = async () => {
        try {
            setLoading(true);
            const res = await axios.post("/getEdetailing", { bu_id: buParam, user_type: userTypeParam });
            setRows(Array.isArray(res?.data?.data) ? res.data.data : []);
            applyAccStat(res?.data?.acc_stat);
        } catch (error) {
            console.error(error);
            setRows([]);
            applyAccStat(error?.response?.data?.acc_stat);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        (async () => {
            try {
                const res = await axios.post("/getEdetailingMasters");
                setBrands(res?.data?.brands || []);
                setUserTypes(res?.data?.userTypes || []);
            } catch (e) { console.error(e); }
        })();
    }, []);

    useEffect(() => { loadTree(); }, [buParam, userTypeParam]);

    const load = () => navigate(`/detailing/edetailing/${btoa(String(buId))}/${btoa(String(utId))}`);

    const toggle = (key) => setOpen((prev) => {
        const next = new Set(prev);
        if (next.has(key)) next.delete(key); else next.add(key);
        return next;
    });

    /* ---------- name dialogs: group / range / sub range ---------- */
    const openName = (cfg) => { setNameErr(""); setNameDlg({ open: true, value: "", oldName: "", path: [], ...cfg }); };

    const askSaveName = () => {
        if (!nameDlg.value.trim()) { setNameErr("Enter Name"); return; }
        const isEdit = nameDlg.mode === "edit";
        const label = { group: "Group Name", range: "Range Name", sub: "Sub Range Name" }[nameDlg.type];
        setConfirm({
            open: true,
            title: label,
            message: `Are you sure you want ${isEdit ? "Update" : "Add"} ${label}?`,
            onConfirm: saveName,
        });
    };

    const saveName = async () => {
        const { type, value, catId, oldName, path, mode } = nameDlg;
        try {
            let res;
            if (type === "group") res = await axios.post("/upd_group_name", { grp_id: catId || 0, grp_name: value.trim() });
            else if (type === "range") res = await axios.post("/upd_range_name", { cat_id: catId, range_name: value.trim(), old_name: oldName });
            else res = await axios.post("/upd_sub_range_name", { cat_id: catId, path, sub_range: value.trim() });
            const st = res?.data?.status;
            if (st === 300) showAlert.error("Name Already Exists!");
            else if (st === 200) {
                showAlert.success(`${mode === "edit" ? "Updated" : "Added"} Successfuly`);
                setNameDlg({ open: false });
                loadTree();
            } else showAlert.error(res?.data?.message || "Unable to Add/Update");
        } catch (e) {
            console.error(e);
            showAlert.error("Unable to Update. Please Contact Admin!!");
        } finally {
            setConfirm((p) => ({ ...p, open: false }));
        }
    };

    /* ---------- delete ---------- */
    const doDelete = async (url, payload) => {
        try {
            const res = await axios.post(url, payload);
            if (res?.data?.status === 200) { showAlert.success("Deleled Successfuly"); loadTree(); }
            else showAlert.error("Unable to Add/Update");
        } catch (e) {
            console.error(e);
            showAlert.error("Unable to Update. Please Contact Admin!!");
        } finally {
            setConfirm((p) => ({ ...p, open: false }));
        }
    };

    const askDeleteNode = (node) => {
        const isGroup = node.depth === 0;
        setConfirm({
            open: true,
            title: "Are you sure you want Delete?",
            message: node.depth < MAX_DEPTH || isGroup
                ? `Note: if any document heirarchy under ${isGroup ? "this category" : node.name} will also get Deleted!!`
                : "",
            onConfirm: () => (isGroup
                ? doDelete("/delete_cat", { cat_id: node.catId })
                : doDelete("/delete_sub_name", { cat_id: node.catId, path: node.path })),
        });
    };

    /* ---------- documents ---------- */
    const viewDoc = async (d) => {
        try {
            const res = await axios.post("/view_file", { file: d.file_path, file_path: d.file_name });
            if (res?.data?.status === 200) setFileView({ open: true, url: res.data.url });
            else showAlert.error("Unable to View");
        } catch (e) {
            console.error(e);
            showAlert.error("Unable to View. Please Contact Admin!!");
        }
    };

    const editDoc = (d) => {
        const enc = btoa(String(d.det_id));
        navigate(Number(d.doc_type_id) === 1 ? `/detailing/add_new_detailing/${enc}` : `/detailing/add_new_detailing_mrt/${enc}`);
    };

    /* ---------- the three-dot menu per row ---------- */
    const menuItems = (node) => {
        if (!node || !canModify) return [];
        const items = [];
        if (node.depth === 0) {
            items.push(["Edit Group Name", () => openName({ type: "group", mode: "edit", value: node.name, catId: node.catId })]);
            items.push(["Add Range", () => openName({ type: "range", mode: "add", catId: node.catId })]);
        } else {
            if (node.depth === 1) {
                items.push(["Edit Range Name", () => openName({ type: "range", mode: "edit", value: node.name, oldName: node.name, catId: node.catId })]);
            }
            if (node.depth < MAX_DEPTH) {
                items.push(["Add Sub Range", () => openName({ type: "sub", mode: "add", catId: node.catId, path: node.path })]);
            }
        }
        items.push(["Delete", () => askDeleteNode(node)]);
        return items;
    };

    const renderNode = (node, idx) => {
        const isOpen = open.has(node.key);
        const hasKids = node.children.length > 0 || node.docs.length > 0;
        const bg = DEPTH_COLORS[Math.min(node.depth, DEPTH_COLORS.length - 1)];
        return (
            <Box key={node.key}>
                <Box sx={{
                    display: "flex", justifyContent: "space-between", alignItems: "center", mb: 0.5, px: 2, py: 1.5,
                    backgroundColor: bg, borderLeft: node.color ? `5px solid ${node.color}` : "none", borderRadius: "3px",
                }}>
                    <Typography sx={{ fontWeight: 600, fontSize: 15 }}>
                        {node.depth === 0 ? `${idx + 1}. ${node.name}` : node.name}
                    </Typography>
                    <Box>
                        {menuItems(node).length > 0 && (
                            <IconButton size="small" onClick={(e) => setMenu({ el: e.currentTarget, node })}><MoreVertIcon /></IconButton>
                        )}
                        {hasKids && (
                            <IconButton size="small" sx={{ color: "green" }} onClick={() => toggle(node.key)}>
                                {isOpen ? <RemoveIcon /> : <AddIcon />}
                            </IconButton>
                        )}
                    </Box>
                </Box>
                {isOpen && (
                    <Box sx={{ ml: 4 }}>
                        {node.children.map((c, i) => renderNode(c, i))}
                        {node.docs.map((d, i) => (
                            <Box key={`${d.det_id}-${d.rep_form_id}-${i}`} sx={{
                                display: "flex", justifyContent: "space-between", alignItems: "center", mb: 0.5, px: 2, py: 1,
                                backgroundColor: DOC_COLOR, borderRadius: "3px",
                            }}>
                                <Typography sx={{ fontSize: 14 }}>
                                    {d.doc_title}
                                    {d.doc_type_name && <Typography component="span" sx={{ ml: 1, fontSize: 12, color: "#666" }}>({d.doc_type_name})</Typography>}
                                </Typography>
                                <Box>
                                    <IconButton size="small" onClick={() => viewDoc(d)}><VisibilityIcon fontSize="small" /></IconButton>
                                    {canModify && <IconButton size="small" onClick={() => editDoc(d)}><MdOutlineEdit size={15} /></IconButton>}
                                </Box>
                            </Box>
                        ))}
                    </Box>
                )}
            </Box>
        );
    };

    const dlgTitle = { group: "Group Name", range: "Range Name", sub: "Sub Range Name" }[nameDlg.type] || "";

    return (
        <Layout breadcrumb={[{ label: "Home", path: "/" }, { label: "Detailing" }, { label: "Upload Detailing" }]}>
            <Box p={2} display="flex" flexDirection="column" gap={2}>
                <h1 className="mainTitle">Upload Detailing</h1>

                <Box sx={{ backgroundColor: "white", borderRadius: "6px", p: 2, display: "flex", gap: 2, alignItems: "center", flexWrap: "wrap" }}>
                    <FormControl size="small" sx={{ width: 260 }}>
                        <InputLabel id="buSel">Business Unit</InputLabel>
                        <Select labelId="buSel" label="Business Unit" value={buId} onChange={(e) => setBuId(e.target.value)}>
                            <MenuItem style={{ fontSize: "11px" }} value="0">Select Business Unit</MenuItem>
                            {brands.map((b) => <MenuItem key={b.id} style={{ fontSize: "11px" }} value={String(b.id)}>{b.brand_name}</MenuItem>)}
                        </Select>
                    </FormControl>
                    <FormControl size="small" sx={{ width: 260 }}>
                        <InputLabel id="utSel">User Type</InputLabel>
                        <Select labelId="utSel" label="User Type" value={utId} onChange={(e) => setUtId(e.target.value)}>
                            <MenuItem style={{ fontSize: "11px" }} value="0">Select User Type</MenuItem>
                            {userTypes.map((t) => <MenuItem key={t.id} style={{ fontSize: "11px" }} value={String(t.id)}>{t.client_alias}</MenuItem>)}
                        </Select>
                    </FormControl>
                    <Button variant="contained" color="success" sx={{ textTransform: "none" }} onClick={load}>Load</Button>
                </Box>

                <Box sx={{ backgroundColor: "white", borderRadius: "6px", p: 2, width: { lg: "70%", xs: "100%" } }}>
                    {canAdd && (
                        <Typography sx={{ textDecoration: "underline", cursor: "pointer", mb: 1 }}
                            onClick={() => openName({ type: "group", mode: "add", catId: 0 })}>
                            Add New Group
                        </Typography>
                    )}
                    {loading ? <Typography>Loading...</Typography> : tree.length === 0
                        ? <Typography>No Records Found.</Typography>
                        : tree.map((n, i) => renderNode(n, i))}
                </Box>
            </Box>

            <Menu anchorEl={menu.el} open={!!menu.el} onClose={() => setMenu({ el: null, node: null })}>
                {menuItems(menu.node).map(([label, fn]) => (
                    <MenuItem key={label} sx={{ fontSize: 14 }} onClick={() => { setMenu({ el: null, node: null }); fn(); }}>{label}</MenuItem>
                ))}
            </Menu>

            {/* group / range / sub range name */}
            <Dialog open={!!nameDlg.open} onClose={() => setNameDlg({ open: false })} fullWidth maxWidth="xs">
                <DialogTitle>{dlgTitle}</DialogTitle>
                <DialogContent>
                    <TextField
                        autoFocus fullWidth size="small" sx={{ mt: 1 }} value={nameDlg.value || ""}
                        onChange={(e) => {
                            const onlyText = e.target.value.replace(/[^a-zA-Z0-9_\-\/ ]/g, "").replace(/^\s+/, "");
                            setNameDlg((p) => ({ ...p, value: onlyText }));
                            setNameErr("");
                        }}
                        error={!!nameErr} helperText={nameErr}
                    />
                </DialogContent>
                <DialogActions>
                    <Button variant="outlined" onClick={() => setNameDlg({ open: false })}>Close</Button>
                    <Button variant="contained" color="warning" onClick={askSaveName}>{nameDlg.mode === "edit" ? "Update" : "Add"}</Button>
                </DialogActions>
            </Dialog>

            {/* document viewer */}
            <Dialog open={fileView.open} onClose={() => setFileView({ open: false, url: "" })} fullWidth maxWidth="xl">
                <DialogContent>
                    <iframe title="document" src={fileView.url} style={{ width: "100%", height: "75vh", border: 0 }} />
                </DialogContent>
                <DialogActions>
                    <Button variant="outlined" onClick={() => setFileView({ open: false, url: "" })}>Close</Button>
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
        </Layout>
    );
};

export default EDetailing;