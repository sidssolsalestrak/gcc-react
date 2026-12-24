import React, { useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import {
    Box,
    Grid,
    FormControl,
    FormHelperText,
    InputLabel,
    Select,
    MenuItem,
    Button,
    IconButton,
    Radio,
    TextField,
    Typography,
    Dialog,
    DialogTitle,
    DialogContent,
    DialogActions,
    CircularProgress
} from "@mui/material";
import CloudUploadIcon from "@mui/icons-material/CloudUpload";
import CloseIcon from "@mui/icons-material/Close";
import { FaEdit, FaTrash, FaEye } from "react-icons/fa";
import { jwtDecode } from "jwt-decode";
import api from "../../services/api";
import DataTable from "../../utils/dataTable";
import Layout from "../../layout";
import useToast from "../../utils/useToast";
import ConfirmationDialog from "../../utils/confirmDialog";
import CommonAppSelect from "../../utils/CommonAppSelect";

const emptyMapForm = { map_id: 0, cat: 0, sub: 0, rep: 0, sort: -1 };
const emptyMapErrors = { cat: "", sub: "" };

const UPLOAD_SUB_IMG_URL = "/uploadDetSubImage";
const DELETE_SUB_URL = "/deleteDetSub";

const TEAM_OPTIONS = [
    { id: 1, team_name: "Medical Representative" },
    { id: 2, team_name: "Key Account Manager" },
    { id: 3, team_name: "Merchandiser" }
];

const ALLOWED_EXT = {
    1: { exts: ["zip"], msg: "Please Select .zip file to Upload" },
    2: { exts: ["pdf"], msg: "Please Select pdf file to Upload" },
    3: { exts: ["jpg", "jpeg", "png"], msg: "Please Select Image file to Upload" }
};

const ACCEPT_MAP = { 1: ".zip", 2: ".pdf", 3: ".jpg,.jpeg,.png" };

const getTypeKey = (docTypeId, options) => {
    const opt = options.find((o) => String(o.id) === String(docTypeId));
    const name = String(opt?.doc_name || "").toLowerCase();
    if (name.includes("image")) return 3;
    if (name.includes("pdf")) return 2;
    if (name.includes("zip")) return 1;
    return Number(docTypeId) || 0;
};

const validateUploadFile = (file, typeKey) => {
    const fileName = file.name;
    const dot = fileName.lastIndexOf(".");
    const fileExt = dot >= 0 ? fileName.slice(dot + 1).toLowerCase() : "";
    const baseName = dot >= 0 ? fileName.slice(0, dot) : fileName;

    const rule = ALLOWED_EXT[typeKey];
    if (rule && !rule.exts.includes(fileExt)) return rule.msg;
    if (typeKey === 3 && file.type && !file.type.startsWith("image/")) return rule.msg;

    if (!/^[0-9A-Za-z_-]+$/.test(baseName)) {
        return "Filename must contain only Alphabets & Hyphen (-) (No numbers or Symbols).";
    }
    return "";
};

const resolveFileUrl = (path) => {
    const value = String(path || "").trim();
    if (!value) return "";
    if (/^(https?:)?\/\//i.test(value) || value.startsWith("blob:") || value.startsWith("data:")) return value;
    const base = String(api.defaults.baseURL || "").replace(/\/+$/, "");
    return `${base}/${value.replace(/^\/+/, "")}`;
};

const toIdArray = (value) =>
    String(value ?? "")
        .split(",")
        .map(Number)
        .filter(Boolean);

const sameIds = (a, b) =>
    a.length === b.length && a.every((id) => b.map(Number).includes(Number(id)));

const isSameForm = (a, b) =>
    Number(a.type) === Number(b.type) &&
    Number(a.range) === Number(b.range) &&
    a.title.trim() === b.title.trim() &&
    sameIds(a.Buisnessunit, b.Buisnessunit) &&
    sameIds(a.region, b.region) &&
    sameIds(a.team, b.team);

function SubPreviewImage({ src, name, stamp }) {
    const [failed, setFailed] = useState(false);

    useEffect(() => {
        setFailed(false);
    }, [src, stamp]);

    const url = resolveFileUrl(src);
    if (!url || failed) {
        return <Typography sx={{ fontSize: "12px", color: "text.secondary" }}>No image</Typography>;
    }
    const finalUrl = stamp ? `${url}${url.includes("?") ? "&" : "?"}v=${stamp}` : url;
    return <img src={finalUrl} alt={name} style={{ height: 50 }} onError={() => setFailed(true)} />;
}

function AddNewDetailingMRT() {
    const location = useLocation();
    const navigate = useNavigate();
    const params = useParams();
    const toast = useToast();

    const isMrt = location.pathname.toLowerCase().includes("mrt");
    const mode = isMrt ? 2 : 1;
    const listPath = isMrt ? "detailing/add_det_mrt" : "detailing/add_det";
    const list2path = isMrt ? "/detailing/add_det_mrt" : "/detailing/add_det";
    const formPath = isMrt ? "/detailing/add_new_detailing_mrt" : "/detailing/add_new_detailing";
    let decodedId = 0;
    try {
        decodedId = params.editId ? Number(atob(params.editId)) || 0 : 0;
    } catch (err) {
        decodedId = 0;
    }

    const [accStat, setAccStat] = useState(null);
    const hasStat = (allowed) => accStat !== null && allowed.includes(Number(accStat));
    const canAdd = hasStat([0, 1, 2]);
    const canModify = hasStat([0, 2]);

    useEffect(() => {
        const resolveAccStat = async () => {
            setAccStat(null);
            try {
                const res = await api.post("/getAccStat", { menu_url: listPath});
                const stat = res.data?.data?.acc_stat;
                if (stat !== null && stat !== undefined) {
                    localStorage.setItem("acc_stat", stat);
                    setAccStat(String(stat));
                }
            } catch (err) {
                console.log(err);
            }
        };
        resolveAccStat();
    }, [listPath]);

    const previewTriggered = useRef(false);

    const fileInputRef = useRef(null);
    const subImgInputRef = useRef(null);
    const [fileError, setFileError] = useState("");
    const [subImgError, setSubImgError] = useState("");
    const [subImgSuccess, setSubImgSuccess] = useState("");

    const [userType, setUserType] = useState(null);
    const [doctypeoptions, setDoctypeOptions] = useState([]);
    const [buisnessunitoption, setbuisnessunitoption] = useState([]);
    const [rangeOption, setRangeOption] = useState([]);
    const [regoption, setRegOption] = useState([]);
    const [modifyLoading, setModifyLoading] = useState(false);
    const [errors, setErrors] = useState({});
    const [hiddenZip, setHiddenZip] = useState("");
    const [storedPdfName, setStoredPdfName] = useState("");
    const [previewOpen, setPreviewOpen] = useState(false);
    const [previewUrl, setPreviewUrl] = useState("");
    const [previewType, setPreviewType] = useState("");
    const [previewName, setPreviewName] = useState("");

    const [pageViewOpen, setPageViewOpen] = useState(false);
    const [pageViewUrl, setPageViewUrl] = useState("");
    const [pageViewTitle, setPageViewTitle] = useState("");

    const [mapOpen, setMapOpen] = useState(false);
    const [mapLoading, setMapLoading] = useState(false);
    const [mapViewData, setMapViewData] = useState([]);
    const [mapCatOptions, setMapCatOptions] = useState([]);
    const [mapSubOptions, setMapSubOptions] = useState([]);
    const [mapRepOptions, setMapRepOptions] = useState([]);
    const [mapSortOptions, setMapSortOptions] = useState([]);
    const [mapEditOrd, setMapEditOrd] = useState(null);
    const [mapForm, setMapForm] = useState(emptyMapForm);
    const [mapErrors, setMapErrors] = useState(emptyMapErrors);
    const [originalForm, setOriginalForm] = useState(null);
    const [originalMap, setOriginalMap] = useState(null);
    const [sortKey, setSortKey] = useState("");

    const isMapChanged =
        mapForm.map_id === 0 ||
        ["cat", "sub", "rep", "sort"].some(
            (key) => Number(mapForm[key]) !== Number(originalMap?.[key])
        );

    const [subList, setSubList] = useState([]);
    const [subLoading, setSubLoading] = useState(false);
    const [tempPages, setTempPages] = useState([]);
    const [tempLoading, setTempLoading] = useState(false);
    const [subUploadOpen, setSubUploadOpen] = useState(false);
    const [subUploadId, setSubUploadId] = useState(0);
    const [subImgFile, setSubImgFile] = useState(null);
    const [storedFolder, setStoredFolder] = useState("");
    const [imgStamp, setImgStamp] = useState(0);
    const [selectedPages, setSelectedPages] = useState({});

    const pageGroups = useMemo(() => {
        const map = new Map();
        tempPages.forEach((p) => {
            const key = p.folder_name || "";
            if (!map.has(key)) {
                map.set(key, {
                    id: key,
                    key,
                    folder_name: key,
                    main_folder_name: p.main_folder_name || "",
                    files: []
                });
            }
            map.get(key).files.push({ id: p.id, file_name: p.file_name });
        });
        return Array.from(map.values());
    }, [tempPages]);

    useEffect(() => {
        setSelectedPages((prev) => {
            const next = {};
            pageGroups.forEach((g) => {
                const kept = g.files.some((f) => String(f.id) === String(prev[g.key]));
                next[g.key] = kept ? prev[g.key] : g.files[0].id;
            });
            return next;
        });
    }, [pageGroups]);


    useEffect(() => {
        if (!mapOpen || Number(mapForm.sub) === 0) {
            setMapSortOptions([]);
            return;
        }

        let cancelled = false;

        const fetchSortOptions = async () => {
            try {
                const response = await api.post("/getMapSortOrder", {
                    doc_cat_sub_id: mapForm.sub,
                    rep_form_id: mode === 1 ? mapForm.rep : 0
                });

                if (cancelled) return;

                const options = Array.isArray(response.data.data)
                    ? response.data.data
                    : [];

                setMapSortOptions(options);

                if (
                    mapForm.map_id > 0 &&
                    Number(mapForm.sort) === -1 &&
                    Number(mapForm.sub) === Number(originalMap?.sub) &&
                    Number(mapForm.rep) === Number(originalMap?.rep)
                ) {
                    const ownMapping = options.find(
                        (option) => Number(option.id) === Number(mapForm.map_id)
                    );

                    if (ownMapping) {
                        setMapForm((prev) => ({
                            ...prev,
                            sort: Number(ownMapping.id)
                        }));

                        setOriginalMap((prev) =>
                            prev
                                ? { ...prev, sort: Number(ownMapping.id) }
                                : prev
                        );
                    }
                }
            } catch (err) {
                if (!cancelled) {
                    console.log("sort order err", err);
                    setMapSortOptions([]);
                }
            }
        };

        fetchSortOptions();

        return () => {
            cancelled = true;
        };
    }, [mapOpen,mapForm.sub,mapForm.rep,mapForm.map_id,mapForm.sort,originalMap?.sub,originalMap?.rep,mode]);

    const [confirmationDialog, setConfirmationDialog] = useState({
        open: false,
        title: "",
        message: "",
        onConfirm: null,
        confirmText: "Confirm",
        cancelText: "Cancel",
        confirmColor: "primary"
    });

    const [form, setForm] = useState({
        type: 0,
        Buisnessunit: [],
        range: -1,
        title: "",
        region: [],
        team: [],
        file: null
    });

    const isFormChanged =
        decodedId === 0 ||
        !!form.file ||
        (originalForm !== null && !isSameForm(form, originalForm));

    const typeKey = getTypeKey(form.type, doctypeoptions);

    const menuStyle = {
        PaperProps: {
            style: {
                maxHeight: 200
            }
        }
    };

    const handleChange = (e) => {
        const { name, value } = e.target;
        setForm((prev) => ({
            ...prev,
            [name]: value,
            ...(name === "type" ? { file: null } : {})
        }));
        setErrors((prev) => ({ ...prev, [name]: "" }));
        if (name === "type") {
            if (fileInputRef.current) fileInputRef.current.value = "";
            setFileError("");
        }
    };

    const resetFileInput = () => {
        if (fileInputRef.current) fileInputRef.current.value = "";
        setForm((prev) => ({ ...prev, file: null }));
    };

    const handleFileChange = (e) => {
        setFileError("");

        const file = e.target.files[0];
        if (!file) {
            setForm((prev) => ({ ...prev, file: null }));
            return;
        }

        if (!form.type || Number(form.type) === 0) {
            toast.warning ? toast.warning("Please Select Document Type") : toast.error("Please Select Document Type");
            resetFileInput();
            return;
        }

        const err = validateUploadFile(file, typeKey);
        if (err) {
            setFileError(err);
            resetFileInput();
            return;
        }

        setErrors((prev) => ({ ...prev, file: "" }));
        setForm((prev) => ({ ...prev, file }));
    };

    useEffect(() => {
        fetchCatTypeData();
        fetchBuisnessunitData();
        fetchRangeOption();
        fetchRegData();
    }, [location.pathname]);

    useEffect(() => {
        if (decodedId > 0) fetchEditData();
    }, [decodedId, location.pathname]);

    useEffect(() => {
        previewTriggered.current = false;
    }, [decodedId]);

    useEffect(() => {
        const token = localStorage.getItem("session-token");
        if (token) {
            try {
                const decoded = jwtDecode(token);
                setUserType(decoded.user_type);
            } catch (err) {
                console.log(err);
            }
        }
    }, []);

    useEffect(() => {
        if (!mapOpen || Number(mapForm.cat) === 0) {
            setMapSubOptions([]);
            return;
        }
        const fetchSub = async () => {
            try {
                const response = await api.post("/getDocSubCatData", { doc_cat_id: mapForm.cat, mode });
                setMapSubOptions(Array.isArray(response.data.data) ? response.data.data : []);
            } catch (err) {
                console.log("sub cat err", err);
            }
        };
        fetchSub();
    }, [mapForm.cat, mapOpen]);

    useEffect(() => {
        if (!mapOpen || Number(mapForm.sub) === 0) {
            setMapSortOptions([]);
            return;
        }
        const fetchSort = async () => {
            try {
                const response = await api.post("/getMapSortOrder", {
                    doc_cat_sub_id: mapForm.sub,
                    rep_form_id: mode === 1 ? mapForm.rep : 0
                });
                console.log("map sort order response",response)
                const options = Array.isArray(response.data.data) ? response.data.data : [];
                setMapSortOptions(options);
                console.log("saved ord:", mapEditOrd, "map_id:", mapForm.map_id);
                console.table(options);
                if (mapEditOrd !== null) {
                const own = options.find((o) => Number(o.id) === Number(mapForm.map_id));

                const previous = options
                    .filter((o) => Number(o.ord_id) < Number(mapEditOrd))
                    .sort((a, b) => Number(b.ord_id) - Number(a.ord_id))[0];

                const match = own || previous;

                if (match) {
                    setMapForm((prev) => ({ ...prev, sort: Number(match.id) }));
                    setOriginalMap((prev) => prev && { ...prev, sort: Number(match.id) });
                }
                setMapEditOrd(null);
            }
            } catch (err) {
                console.log("sort order err", err);
            }
        };
        fetchSort();
    }, [mapForm.sub, mapForm.rep, mapOpen, mapEditOrd]);

    const fetchEditData = async () => {
        try {
            const response = await api.post("/doctypedetbyId", { id: decodedId, doc_type_id: 0 });
            const rows = Array.isArray(response.data.data) ? response.data.data : [];
            const row = rows.find((val) => Number(val.det_id) === decodedId);
            console.log("detail by id")
            console.log("row from api:", row, "| file_path:", row?.file_path, "| file_name:", row?.file_name);
            if (!row) {
                toast.error("Detailing not found");
                return null;
            }

            const team = [];
            if (Number(row.med_stat) === 1) team.push(1);
            if (Number(row.kam_stat) === 1) team.push(2);
            if (Number(row.mer_stat) === 1) team.push(3);

            const loadedType = Number(row.doc_type_id) || 0;

            const loadedForm = {
                type: loadedType,
                Buisnessunit: toIdArray(row.cat_id),
                range: Number(row.subcat_id) || 0,
                title: row.doc_title || "",
                region: toIdArray(row.reg_id),
                team,
                file: null
            };
            setForm(loadedForm);
            setOriginalForm(loadedForm);
            setHiddenZip(row.file_path || "");
            setStoredPdfName(row.file_name || "");
            setStoredFolder(row.folder_name || "");
            return loadedType;
        } catch (err) {
            console.log("fetch edit data err", err);
            toast.error("something went wrong Try again!!");
            return null;
        }
    };

    const fetchCatTypeData = async () => {
        try {
            const response = await api.post("/catData", { mode });
            setDoctypeOptions(Array.isArray(response.data.data) ? response.data.data : []);
        } catch (err) {
            console.log("Cat type Error", err);
        }
    };

    const fetchBuisnessunitData = async () => {
        try {
            const response = await api.post("/getBuisnessUnitData");
            setbuisnessunitoption(Array.isArray(response.data.data) ? response.data.data : []);
        } catch (err) {
            console.log("get buisness unit err", err);
        }
    };

    const fetchRangeOption = async () => {
        try {
            const response = await api.post("/getRangeData");
            setRangeOption(Array.isArray(response.data.data) ? response.data.data : []);
        } catch (err) {
            console.log("fetch range option err", err);
        }
    };

    const fetchRegData = async () => {
        try {
            const response = await api.post("/getRegData");
            setRegOption(Array.isArray(response.data.data) ? response.data.data : []);
        } catch (err) {
            console.log("fetch reg option err", err);
        }
    };

    const handlePreview = () => {
        const mimeMap = {
            pdf: "application/pdf",
            png: "image/png",
            jpg: "image/jpeg",
            jpeg: "image/jpeg",
            gif: "image/gif"
        };

        let name = "";
        let url = "";

        if (form.file) {
            name = form.file.name;
            url = URL.createObjectURL(form.file);
        } else if (hiddenZip) {
            const rawName = String(hiddenZip).split("?")[0].split("/").pop() || "file";
            try {
                name = decodeURIComponent(rawName);
            } catch (err) {
                name = rawName;
            }
            url = resolveFileUrl(hiddenZip);
        }

        if (!url) {
            toast.error("Unable to preview the file");
            return;
        }

        const ext = name.split(".").pop().toLowerCase();
        setPreviewName(name);
        setPreviewType(ext === "pdf" ? "pdf" : mimeMap[ext] ? "image" : "other");
        setPreviewUrl(url);
        setPreviewOpen(true);
    };

    const handleClosePreview = () => {
        if (previewUrl.startsWith("blob:")) URL.revokeObjectURL(previewUrl);
        setPreviewUrl("");
        setPreviewType("");
        setPreviewOpen(false);
    };

    const buildPageUrl = (folder, file) => {
        const clean = `${String(folder || "").replace(/^Detailings\//, "")}/${String(file || "")}`
            .split("/")
            .filter(Boolean)
            .map(encodeURIComponent)
            .join("/");
        return `${String(api.defaults.baseURL || "").replace(/\/+$/, "")}/detailing_preview/${clean}`;
    };

    const openPageView = (row) => {
        setPageViewTitle(row.sub_name || "Preview");
        setPageViewUrl(buildPageUrl(row.folder_new_name || row.folder_name, row.file_name));
        setPageViewOpen(true);
    };

    const closePageView = () => {
        if (pageViewUrl.startsWith("blob:")) URL.revokeObjectURL(pageViewUrl);
        setPageViewOpen(false);
        setPageViewUrl("");
    };

    const closeConfirmationDialog = () => {
        setConfirmationDialog((prev) => ({ ...prev, open: false }));
    };

    const handleConfirmSubmit = async () => {
        try {
            setModifyLoading(true);
            const selectedBuIds = form.Buisnessunit.map((id) => String(id));
            const buName = buisnessunitoption
                .filter((val) => selectedBuIds.includes(String(val.id)))
                .map((val) => val.bu_name)
                .join(",");
            const selectedRegIds = form.region.map((id) => String(id));
            const regName = regoption
                .filter((val) => selectedRegIds.includes(String(val.id)))
                .map((val) => val.reg_name)
                .join(",");

            const fd = new FormData();
            fd.append("id", decodedId);
            fd.append("hidden_zip", hiddenZip);
            fd.append("type", form.type);
            fd.append("business_unit", selectedBuIds.join(","));
            fd.append("bu_name", buName);
            fd.append("range", form.range);
            fd.append("title", form.title);
            fd.append("region", selectedRegIds.join(","));
            fd.append("reg_name", regName);
            fd.append("team", form.team.join(","));
            fd.append("mode", mode);
            if (form.file) fd.append("file", form.file);

            const response = await api.post("/addNewDetailing", fd);
            if (response.data.status === 200) {
                toast.success(response.data.message);
                if (decodedId > 0) {
                    if (fileInputRef.current) fileInputRef.current.value = "";
                    const newType = await fetchEditData();
                    if (Number(newType) === 1) {
                        await Promise.all([fetchTempPages(), fetchSubList()]);
                    }
                } else if (response.data.id) {
                    navigate(`${formPath}/${btoa(String(response.data.id))}`, {
                        replace: true,
                    });
                }
            } else {
                toast.error(response.data.message);
            }
        } catch (err) {
            console.log("upload err", err);
            toast.error("something went wrong Try again!!");
        } finally {
            setModifyLoading(false);
            closeConfirmationDialog();
        }
    };

    const handleSubmit = () => {
        const newErrors = {};
        const fileMissing = decodedId > 0 ? !form.file && !hiddenZip : !form.file;

        if (!form.type) newErrors.type = "Please select type";
        if (form.Buisnessunit.length === 0) newErrors.Buisnessunit = "Please select business unit";
        if (Number(form.range) === -1) newErrors.range = "Please select range";
        if (!form.title.trim()) newErrors.title = "Please enter Document title";
        if (form.region.length === 0) newErrors.region = "Please select region";
        if (form.team.length === 0) newErrors.team = "Please select team";
        if (fileMissing) newErrors.file = "Please select file to Upload";
        setErrors(newErrors);

        if (Object.keys(newErrors).length > 0) {
            toast.error("Please fill all required fields");
            return;
        }

        setConfirmationDialog((prev) => ({
            ...prev,
            open: true,
            title: "Confirmation",
            message: decodedId > 0
                ? "Are you sure you want to update this detailing?"
                : "Are you sure you want to upload this detailing?",
            confirmText: "OK",
            cancelText: "Close",
            confirmColor: "primary",
            onConfirm: handleConfirmSubmit
        }));
    };

    const handleDelete = async () => {
        try {
            setModifyLoading(true);
            const response = await api.post("/delete_edet", { user_id: decodedId });
            if (response.data.status === 200) {
                toast.success(response.data.message);
                navigate(list2path);
            } else {
                toast.error(response.data.message);
            }
        } catch (err) {
            console.log("delete err", err);
            toast.error("something went wrong Try again!!");
        } finally {
            setModifyLoading(false);
            closeConfirmationDialog();
        }
    };

    const showDeleteConfirmation = () => {
        setConfirmationDialog((prev) => ({
            ...prev,
            open: true,
            title: "Confirmation",
            message: "Are you sure you want Delete Detailing?",
            confirmText: "OK",
            cancelText: "Close",
            confirmColor: "primary",
            onConfirm: handleDelete
        }));
    };

    const loadMapRows = async () => {
        try {
            setMapLoading(true);
            const response = await api.post("/getDocMapData", { doc_id: decodedId, mode });
            setMapViewData(Array.isArray(response.data.data) ? response.data.data : []);
        } catch (err) {
            console.log("map view err", err);
            toast.error("something went wrong Try again!!");
        } finally {
            setMapLoading(false);
        }
    };

    const handleMapview = async () => {
        setMapForm(emptyMapForm);
        setMapErrors(emptyMapErrors);
        setMapEditOrd(null);
        setMapViewData([]);
        setMapOpen(true);
        try {
            const catRes = await api.post("/getDocCatData", { mode });
            setMapCatOptions(Array.isArray(catRes.data.data) ? catRes.data.data : []);
            if (mode === 1) {
                const repRes = await api.post("/getRepFormData");
                setMapRepOptions(Array.isArray(repRes.data.data) ? repRes.data.data : []);
            }
        } catch (err) {
            console.log("map master err", err);
        }
        await loadMapRows();
    };

    useEffect(() => {
        if (location.state?.openMap && decodedId > 0 && accStat !== null) {
            if (canAdd) handleMapview();
            navigate(location.pathname, { replace: true, state: null });
        }
    }, [location.state?.openMap, decodedId, accStat]);

    const handleCloseMap = () => {
        setMapOpen(false);
        setMapForm(emptyMapForm);
        setMapErrors(emptyMapErrors);
        setMapEditOrd(null);
    };

    const handleMapEdit = (row) => {
        console.log("handleMap edit passes",row)
        const values = {
            map_id: Number(row.map_id) || 0,
            cat: Number(row.doc_cat_id) || 0,
            sub: Number(row.doc_cat_sub_id) || 0,
            rep: Number(row.rep_form_id) || 0,
            sort: -1
        };
        setMapErrors(emptyMapErrors);
        setMapEditOrd(row.ord_id ?? null);
        setMapForm(values);
        setOriginalMap(values);
    };

    const handleMapSave = () => {
        const newErrors = { cat: "", sub: "" };
        if (Number(mapForm.cat) === 0) newErrors.cat = "Please select document category";
        if (Number(mapForm.sub) === 0) newErrors.sub = "Please select document sub category";
        setMapErrors(newErrors);

        if (newErrors.cat || newErrors.sub) {
            toast.error("Please fill all required fields");
            return;
        }
        console.log("map form sort which passes",mapForm.sort)
        console.log("map sort id which passes",mapForm.map_id && mapForm.sort === originalMap?.sort ? 0 : mapForm.sort)
        setConfirmationDialog((prev) => ({
            ...prev,
            open: true,
            title: "Confirmation",
            message: mapForm.map_id === 0
                ? "Are you sure you want Add Mapping?"
                : "Are you sure you want Update Mapping?",
            confirmText: "Yes",
            cancelText: "Cancel",
            confirmColor: "primary",
            onConfirm: async () => {
                try {
                    setModifyLoading(true);
                    const response = await api.post("/addDocMapping", {
                        doc_type_det_id: decodedId,
                        hidden_map_id: mapForm.map_id,
                        doc_cat_id: mapForm.cat,
                        doc_cat_sub_id: mapForm.sub,
                        rep_form_id: mode === 1 ? mapForm.rep : 0,
                        ord_id: mapForm.map_id && mapForm.sort === originalMap?.sort ? 0 : mapForm.sort
                    });
                    if (response.data.status === 200) {
                        toast.success("Mapped Successfuly");
                        setMapForm(emptyMapForm);
                        setMapErrors(emptyMapErrors);
                        setMapEditOrd(null);
                        await loadMapRows();
                    } else {
                        toast.error("Unable to Map");
                    }
                } catch (err) {
                    console.log("map save err", err);
                    toast.error("something went wrong. Try again!!");
                } finally {
                    setModifyLoading(false);
                    closeConfirmationDialog();
                }
            }
        }));
    };

    const showMapDeleteConfirmation = (row) => {
        setConfirmationDialog((prev) => ({
            ...prev,
            open: true,
            title: "Confirmation",
            message: "Are you sure you want Delete Mapping?",
            confirmText: "Yes",
            cancelText: "Cancel",
            confirmColor: "primary",
            onConfirm: async () => {
                try {
                    setModifyLoading(true);
                    const response = await api.post("/deleteDocMapping", { sub_id: row.map_id });
                    if (response.data.status === 200) {
                        toast.success("Deleted Successfuly");
                        setMapForm(emptyMapForm);
                        setMapErrors(emptyMapErrors);
                        setMapEditOrd(null);
                        await loadMapRows();
                    } else {
                        toast.error("Unable to Delete");
                    }
                } catch (err) {
                    console.log("map delete err", err);
                    toast.error("something went wrong. Try again!!");
                } finally {
                    setModifyLoading(false);
                    closeConfirmationDialog();
                }
            }
        }));
    };

    const Documentdetcol = [
        { field: "doc_cat_name", headerName: "Category" },
        { field: "doc_sub_name", headerName: "Sub Category" },
        ...(mode === 1 ? [{ field: "rep_desc", headerName: "Report Form" }] : []),
        ...(canModify ? [{
            field: "",
            headerName: "Action",
            renderCell: ({ row }) => (
                <div style={{ display: "flex", gap: 12 }}>
                    <div className="editBtn actionBtn">
                        <FaEdit style={{ cursor: "pointer" }} onClick={() => handleMapEdit(row)} />
                    </div>
                    <div className="dltBtn actionBtn">
                        <FaTrash
                            style={{ cursor: "pointer", color: "red" }}
                            onClick={() => showMapDeleteConfirmation(row)}
                        />
                    </div>
                </div>
            )
        }] : [])
    ];

    const fetchSubList = async () => {
        if (decodedId <= 0) return;
        try {
            setSubLoading(true);
            const response = await api.post("/getDocTypeDetSub", { id: decodedId });
            const rows = Array.isArray(response.data.data) ? response.data.data : [];
            setSubList(rows.map((r, i) => ({ ...r, sl: i + 1 })));
        } catch (err) {
            console.log("det sub err", err);
            toast.error("something went wrong Try again!!");
        } finally {
            setSubLoading(false);
        }
    };

    const fetchTempPages = async () => {
        if (decodedId <= 0) return;
        try {
            setTempLoading(true);
            const response = await api.post("/getTempData", { id: decodedId });
            const rows = Array.isArray(response.data.data) ? response.data.data : [];
            setTempPages(rows);
        } catch (err) {
            console.log("get temporary pages error", err);
            toast.error("Unable to load extracted HTML pages");
        } finally {
            setTempLoading(false);
        }
    };

    const saveAllPages = async () => {
        const ids = pageGroups.map((g) => Number(selectedPages[g.key])).filter(Boolean);
        if (ids.length === 0) {
            toast.error("No HTML pages to add");
            closeConfirmationDialog();
            return;
        }
        try {
            setModifyLoading(true);
            const response = await api.post("/detailingSubAdd", { det_id: decodedId, ids });
            if (response.data.status === 200) {
                toast.success(response.data.message || "Updated Successfuly");
                await fetchTempPages();
                await fetchSubList();
            } else {
                toast.error(response.data.message || "Unable to Update");
            }
        } catch (err) {
            console.log("save pages error", err);
            toast.error("something went wrong.Try again!");
        } finally {
            setModifyLoading(false);
            closeConfirmationDialog();
        }
    };

    const showAddPagesConfirmation = () => {
        const ids = pageGroups.map((g) => Number(selectedPages[g.key])).filter(Boolean);
        if (ids.length === 0) {
            toast.error("No HTML pages to add");
            return;
        }
        setConfirmationDialog((prev) => ({
            ...prev,
            open: true,
            title: "Confirmation",
            message: "Are you sure you want Add Sub Data?",
            confirmText: "Yes",
            cancelText: "Cancel",
            confirmColor: "primary",
            onConfirm: saveAllPages
        }));
    };

    const showTempDeleteConfirmation = (group) => {
        setConfirmationDialog((prev) => ({
            ...prev,
            open: true,
            title: "Confirmation",
            message: "Are you sure you want Delete?",
            confirmText: "Yes",
            cancelText: "Cancel",
            confirmColor: "primary",
            onConfirm: async () => {
                try {
                    setModifyLoading(true);
                    const response = await api.post("/deleteTempSub", {
                        det_id: decodedId,
                        ids: group.files.map((f) => Number(f.id))
                    });
                    if (response.data.status === 200) {
                        toast.success(response.data.message || "Deleted Successfuly");
                    } else {
                        toast.error(response.data.message || "Unable to Delete");
                    }
                    await fetchTempPages();
                } catch (err) {
                    console.log("temp delete err", err);
                    toast.error("something went wrong. Try again!!");
                } finally {
                    setModifyLoading(false);
                    closeConfirmationDialog();
                }
            }
        }));
    };

    const tempPageColumns = [
        { field: "main_folder_name", headerName: "Folder Name" },
        { field: "folder_name", headerName: "Sub Folder Name" },
        {
            field: "files",
            headerName: "Files",
            renderCell: ({ row }) => (
                <span style={{ display: "inline-flex", flexWrap: "wrap", gap: 3 }}>
                    {row.files.map((f) => (
                        <span key={f.id} style={{ display: "inline-flex", alignItems: "center" }}>
                            {f.file_name}
                            <Radio
                                size="small"
                                disabled={row.files.length === 1}
                                checked={String(selectedPages[row.key]) === String(f.id)}
                                onChange={() => setSelectedPages((p) => ({ ...p, [row.key]: f.id }))}
                            />
                        </span>
                    ))}
                </span>
            )
        },
       {
            field: "",
            headerName: "",
            renderCell: ({ row }) => (
                <div className="dltBtn actionBtn">
                    <FaTrash style={{ cursor: "pointer", color: "red" }} onClick={() => showTempDeleteConfirmation(row)} />
                </div>
            )
        }
    ];

    useEffect(() => {
        if (decodedId > 0 && Number(form.type) === 1) fetchSubList();
        else setSubList([]);
    }, [decodedId, form.type]);

    useEffect(() => {
        if (decodedId > 0 && Number(form.type) === 1) fetchTempPages();
        else setTempPages([]);
    }, [decodedId, form.type]);

    const openSubUpload = (row) => {
        setSubUploadId(row.id);
        setSubImgFile(null);
        setSubImgError("");
        setSubImgSuccess("");
        setSubUploadOpen(true);
    };

    const closeSubUpload = () => {
        setSubUploadOpen(false);
        setSubImgFile(null);
        setSubImgError("");
        setSubImgSuccess("");
    };

    const handleSubImgChange = (e) => {
        const file = e.target.files[0];
        setSubImgError("");
        setSubImgSuccess("");

        if (!file) {
            setSubImgFile(null);
            return;
        }

        const fileName = file.name;
        const fileExt = fileName.split(".").pop().toLowerCase();
        const baseName = fileName.substring(0, fileName.lastIndexOf("."));

        if (!(fileExt === "jpg" || fileExt === "png" || fileExt === "jpeg")) {
            setSubImgError("Only jpeg / jpg / png files are allowed.");
            e.target.value = "";
            setSubImgFile(null);
        } else if (!/^[a-z_]+$/.test(baseName)) {
            setSubImgError("Filename must contain only alphabets (no numbers or symbols).");
            e.target.value = "";
            setSubImgFile(null);
        } else {
            setSubImgFile(file);
            setSubImgSuccess("Uploaded File : " + fileName);
        }
    };

    const handleSubImgClick = () => {
        setSubImgError("");

        if (!subImgFile) {
            setSubImgError("Please Select Image to Upload");
            return;
        }

        const upd = Number(subUploadId) === 1 ? "Update" : "Add";

        setConfirmationDialog((prev) => ({
            ...prev,
            open: true,
            title: "Confirmation",
            message: `Are you sure you want ${upd} Preview Image?`,
            confirmText: "Yes",
            cancelText: "Cancel",
            confirmColor: "primary",
            onConfirm: handleSubImgUpload
        }));
    };

    const handleSubImgUpload = async () => {
        const upd = Number(subUploadId) === 1 ? "Update" : "Add";
        const upd2 = Number(subUploadId) === 1 ? "Updated" : "Added";
        try {
            setModifyLoading(true);
            const fd = new FormData();
            fd.append("id", subUploadId);
            fd.append("file", subImgFile);
            const response = await api.post(UPLOAD_SUB_IMG_URL, fd, {
                headers: { "Content-Type": "multipart/form-data" }
            });
            if (response.data.status === 200) {
                toast.success("Image " + upd2 + " Successfuly");
                setImgStamp(Date.now());
                closeSubUpload();
                await fetchSubList();
            } else {
                toast.error("Unable to " + upd + " Image");
            }
        } catch (err) {
            console.log("sub img upload err", err);
            toast.error("something went wrong. Try again!!");
        } finally {
            setModifyLoading(false);
            closeConfirmationDialog();
        }
    };

    const viewFromServer = async () => {
        try {
            setModifyLoading(true);
            const response = await api.post(
                "/viewDetailingFile",
                { id: decodedId },
                { responseType: "blob" }
            );
            const blob = response.data;

            if (blob.type && blob.type.includes("application/json")) {
                const err = JSON.parse(await blob.text());
                toast.error(err.message || "Unable to View");
                return;
            }

            const mime = blob.type || "";
            setPreviewName(storedPdfName || form.title || "Preview");
            setPreviewType(mime.includes("pdf") ? "pdf" : mime.startsWith("image/") ? "image" : "other");
            setPreviewUrl(URL.createObjectURL(blob));
            setPreviewOpen(true);
        } catch (err) {
            console.log("view file err", err);
            toast.error("something went wrong. Try again!!");
        } finally {
            setModifyLoading(false);
        }
    };

    const showSubDeleteConfirmation = (row) => {
        setConfirmationDialog((prev) => ({
            ...prev,
            open: true,
            title: "Confirmation",
            message: "Are you sure you want Delete Sub Data?",
            confirmText: "Yes",
            cancelText: "Cancel",
            confirmColor: "primary",
            onConfirm: async () => {
                try {
                    setModifyLoading(true);
                    const response = await api.post(DELETE_SUB_URL, { id: row.id });
                    if (response.data.status === 200) {
                        toast.success(response.data.message || "Deleted Successfuly");
                        await fetchSubList();
                    } else {
                        toast.error(response.data.message || "Unable to Delete");
                    }
                } catch (err) {
                    console.log("sub delete err", err);
                    toast.error("something went wrong Try again!!");
                } finally {
                    setModifyLoading(false);
                    closeConfirmationDialog();
                }
            }
        }));
    };

    const detailingPreviewcolumn = [
        { field: "sl", headerName: "#" },
        { field: "sub_name", headerName: "Sub Name" },
        { field: "folder_name", headerName: "Folder" },
        { field: "file_name", headerName: "File" },
        {
            field: "sub_img",
            headerName: "Preview Image",

            renderCell: ({ row }) => (
                <SubPreviewImage src={row.sub_img} name={row.sub_name} stamp={imgStamp} />
            )
        },
        ...(canModify ? [{
            field: "",
            headerName: "Action",
            renderCell: ({ row }) => (
                <div style={{ display: "flex", gap: 12 }}>
                    <div className="editBtn actionBtn">
                        <FaEdit style={{ cursor: "pointer" }} onClick={() => openSubUpload(row)} />
                    </div>
                    <div className="dltBtn actionBtn">
                        <FaTrash
                            style={{ cursor: "pointer", color: "red" }}
                            onClick={() => showSubDeleteConfirmation(row)}
                        />
                    </div>
                </div>
            )
        }] : [])
    ];

    const storedFileName = (() => {
        if (!hiddenZip) return "";
        console.log("hiddenzip name",hiddenZip)
        const last = String(hiddenZip)
            .split("?")[0]
            .split(/[\\/]/)
            .filter(Boolean)
            .pop() || "";
        try {
            return decodeURIComponent(last);
        } catch (err) {
            return last;
        }
    })();
    console.log("stored file name pases",storedFileName)

    const canPreview =
        Number(form.type) === 1
            ? decodedId > 0 && !form.file && subList.length > 0
            : !!form.file || (decodedId > 0 && !!hiddenZip);

    const handleViewDetailing = () => {
        console.log("form type pases", form.type);
        if (Number(form.type) === 1) {
            if (subList.length === 0) {
                toast.error("No pages available to preview");
                return;
            }
            openPageView(subList[0]);
        } else if (form.file) {
            handlePreview();
        } else {
            viewFromServer();
        }
    };

    const wantsPreview =
        !!location.state?.openPreview ||
        new URLSearchParams(location.search).get("preview") === "1";

    useEffect(() => {
        if (!wantsPreview || decodedId <= 0) return;
        if (previewTriggered.current) return;

        if (Number(form.type) === 0) return;

        if (Number(form.type) === 1) {
            if (subList.length === 0) return;
        } else if (!hiddenZip) {
            return;
        }

        previewTriggered.current = true;
        handleViewDetailing();

        navigate(location.pathname, { replace: true, state: null });
    }, [wantsPreview, decodedId, form.type, hiddenZip, subList]);

    const previewOnly = Number(form.type) === 1 && decodedId > 0 && tempPages.length > 0;

    console.log("page view url pases",pageViewUrl)

    return (
        <Layout
            breadcrumb={[
                { label: "Home", path: "/" },
                { label: "Detailing", path: listPath },
                { label: "Upload Detailing", path: listPath },
                { label: decodedId > 0 ? "Edit Detailing" : "Upload New Detailing", path: location.pathname }
            ]}
        >
            <Box p={2} sx={{ borderRadius: 1 }} display="flex" flexDirection="column" gap={2}>
                <Box sx={{ display: "flex", flexDirection: "row", justifyContent: "space-between" }}>
                    <h1 className="mainTitle">{previewOnly?'Detailing Master - Document Previews':'Upload Detailing'}</h1>
                    <Button size="small" variant="contained" onClick={() => navigate(list2path)}>
                        Back
                    </Button>
                </Box>

                <Grid
                    container
                    spacing={2}
                    sx={{
                        background: "#fff",
                        borderRadius: "10px",
                        boxShadow: "0 1px 3px rgba(0,0,0,0.07), 0 4px 12px rgba(0,0,0,0.04)",
                        padding: "16px 18px",
                        ...(previewOnly && { display: "none" })
                    }}
                >
                    <Grid size={{ xs: 12, md: 3, lg: 3 }}>
                        <FormControl fullWidth size="small" error={Boolean(errors.type)}>
                            <InputLabel id="typelab">Type *</InputLabel>
                            <Select
                                labelId="typelab"
                                label="Type *"
                                name="type"
                                value={form.type}
                                onChange={handleChange}
                                MenuProps={menuStyle}
                            >
                                <MenuItem value={0}>Select Document</MenuItem>
                                {doctypeoptions.map((val) => (
                                    <MenuItem value={val.id} key={val.id}>{val.doc_name}</MenuItem>
                                ))}
                            </Select>
                            {errors.type && <FormHelperText>{errors.type}</FormHelperText>}
                        </FormControl>
                    </Grid>

                    <Grid size={{ xs: 12, md: 3, lg: 3 }}>
                        <CommonAppSelect
                            label="Business Unit"
                            value={form.Buisnessunit}
                            onChange={(e) => handleChange({ target: { name: "Buisnessunit", value: e.target.value } })}
                            multiple
                            options={buisnessunitoption}
                            valueKey="id"
                            labelKey="bu_name"
                            error={Boolean(errors.Buisnessunit)}
                            required={true}
                        />
                        {errors.Buisnessunit && (
                            <Typography sx={{ color: "#d32f2f", fontSize: "9px", ml: 1 }}>
                                {errors.Buisnessunit}
                            </Typography>
                        )}
                    </Grid>

                    <Grid size={{ xs: 12, md: 3, lg: 3 }}>
                        <FormControl fullWidth size="small" error={Boolean(errors.range)}>
                            <InputLabel id="range">Range *</InputLabel>
                            <Select
                                labelId="range"
                                label="Range *"
                                name="range"
                                value={form.range}
                                onChange={handleChange}
                                MenuProps={menuStyle}
                            >
                                <MenuItem value={-1}>Select Range</MenuItem>
                                <MenuItem value={0}>General</MenuItem>
                                {rangeOption.map((val) => (
                                    <MenuItem value={val.id} key={val.id}>{val.sub_name}</MenuItem>
                                ))}
                            </Select>
                            {errors.range && <FormHelperText>{errors.range}</FormHelperText>}
                        </FormControl>
                    </Grid>

                    <Grid size={{ xs: 12, md: 3, lg: 3 }}>
                        <TextField
                            fullWidth
                            label="Title *"
                            size="small"
                            name="title"
                            value={form.title}
                            onChange={(e) => handleChange({ target: { name: "title", value: e.target.value.replace(/^\s+/, "") } })}
                            error={Boolean(errors.title)}
                            helperText={errors.title}
                        />
                    </Grid>

                    <Grid size={{ xs: 12, md: 3, lg: 3 }}>
                        <CommonAppSelect
                            label="Region"
                            value={form.region}
                            onChange={(e) => {
                                setForm((prev) => ({ ...prev, region: e.target.value }));
                                setErrors((prev) => ({ ...prev, region: "" }));
                            }}
                            multiple
                            options={regoption}
                            valueKey="id"
                            labelKey="reg_name"
                            error={Boolean(errors.region)}
                            required={true}
                        />
                        {errors.region && (
                            <Typography sx={{ color: "#d32f2f", fontSize: "9px", ml: 1 }}>
                                {errors.region}
                            </Typography>
                        )}
                    </Grid>

                    <Grid size={{ xs: 12, md: 3, lg: 3 }}>
                        <CommonAppSelect
                            label="Team"
                            value={form.team}
                            onChange={(e) => handleChange({ target: { name: "team", value: e.target.value } })}
                            multiple
                            options={TEAM_OPTIONS}
                            valueKey="id"
                            labelKey="team_name"
                            error={Boolean(errors.team)}
                            required={true}
                        />
                        {errors.team && (
                            <Typography sx={{ color: "#d32f2f", fontSize: "9px", ml: 1 }}>
                                {errors.team}
                            </Typography>
                        )}
                    </Grid>

                    <Grid size={{ xs: 12, md: 3, lg: 3 }}>
                        <Button
                            component="label"
                            role={undefined}
                            variant="outlined"
                            color={errors.file ? "error" : "primary"}
                            tabIndex={-1}
                            startIcon={<CloudUploadIcon />}
                            sx={{
                                width: "100%",
                                maxWidth: 260,
                                justifyContent: "flex-start",
                                textTransform: "none",
                                position: "relative",
                                pr: form.file ? 4 : 2
                            }}
                        >
                            <Box
                                component="span"
                                sx={{
                                    overflow: "hidden",
                                    textOverflow: "ellipsis",
                                    whiteSpace: "nowrap",
                                    display: "block",
                                    maxWidth: "100%"
                                }}
                            >
                                {form.file?.name || "Choose File"}
                            </Box>
                            <input
                                ref={fileInputRef}
                                type="file"
                                accept={ACCEPT_MAP[typeKey] || ""}
                                onChange={handleFileChange}
                                style={{
                                    clip: "rect(0 0 0 0)",
                                    clipPath: "inset(50%)",
                                    height: 1,
                                    overflow: "hidden",
                                    position: "absolute",
                                    bottom: 0,
                                    left: 0,
                                    whiteSpace: "nowrap",
                                    width: 1
                                }}
                            />
                            {form.file && (
                                <IconButton
                                    size="small"
                                    onClick={(e) => {
                                        e.preventDefault();
                                        e.stopPropagation();
                                        resetFileInput();
                                        setFileError("");
                                    }}
                                    sx={{
                                        position: "absolute",
                                        right: 4,
                                        top: "50%",
                                        transform: "translateY(-50%)",
                                        p: "2px",
                                        color: "grey"
                                    }}
                                >
                                    <CloseIcon sx={{ fontSize: 14 }} />
                                </IconButton>
                            )}
                        </Button>
                        {(fileError || errors.file) && (
                            <Typography sx={{ color: "#d32f2f", fontSize: "9px", mt: 0.5 }}>
                                {fileError || errors.file}
                            </Typography>
                        )}
                        <Box sx={{ display: "flex", gap: 1.5, mt: 1, alignItems: "center" }}>
                            {form.file ? (
                                <Typography
                                    sx={{
                                        fontSize: "12px",
                                        overflow: "hidden",
                                        textOverflow: "ellipsis",
                                        whiteSpace: "nowrap"
                                    }}
                                >
                                    {form.file.name}
                                </Typography>
                            ) : (
                            <>
                            {decodedId > 0 && storedFileName && (
                                <Typography
                                    onClick={async () => {
                                        try {
                                            if (Number(form.type) === 1) {
                                                const a = document.createElement("a");
                                                a.href = resolveFileUrl(hiddenZip);
                                                a.download = storedFileName;
                                                a.rel = "noopener noreferrer";
                                                document.body.appendChild(a);
                                                a.click();
                                                a.remove();
                                                return;
                                            }
                                            setModifyLoading(true);
                                            const response = await api.post(
                                                "/viewDetailingFile",
                                                { id: decodedId },
                                                { responseType: "blob" }
                                            );
                                            const blob = response.data;
                                            if (blob.type && blob.type.includes("application/json")) {
                                                const errData = JSON.parse(await blob.text());
                                                toast.error(errData.message || "Unable to Download");
                                                return;
                                            }
                                            const blobUrl = URL.createObjectURL(blob);
                                            const a = document.createElement("a");
                                            a.href = blobUrl;
                                            a.download = storedPdfName || storedFileName;
                                            document.body.appendChild(a);
                                            a.click();
                                            a.remove();
                                            URL.revokeObjectURL(blobUrl);
                                        } catch (err) {
                                            console.log("download err", err);
                                            toast.error("something went wrong. Try again!!");
                                        } finally {
                                            setModifyLoading(false);
                                        }
                                    }}
                                    sx={{
                                        fontSize: "12px",
                                        textDecoration: "underline",
                                        cursor: "pointer",
                                        color: "primary.main"
                                    }}
                                >
                                    Download
                                </Typography>
                            )}
                            {decodedId > 0 && storedFileName && canPreview && (
                                <Typography sx={{ fontSize: "12px" }}>|</Typography>
                            )}
                            {canPreview && (
                                <Typography
                                    onClick={handleViewDetailing}
                                    sx={{
                                        fontSize: "12px",
                                        textDecoration: "underline",
                                        cursor: "pointer",
                                        color: "primary.main"
                                    }}
                                >
                                    View
                                </Typography>
                            )}
                            </>
                            )}
                        </Box>
                    </Grid>

                    <Grid size={{ xs: 12 }}>
                        <Box sx={{ display: "flex", flexDirection: "row", gap: 2 }}>
                            {(decodedId > 0 ? canModify : canAdd) && (
                                <Button size="small" variant="contained" disabled={!isFormChanged || modifyLoading} onClick={handleSubmit}>
                                    {decodedId > 0 ? "Update" : "Add"}
                                </Button>
                            )}
                            {decodedId > 0 && canAdd && (
                                <Button
                                    size="small"
                                    variant="contained"
                                    sx={{ backgroundColor: "green" }}
                                    onClick={handleMapview}
                                >
                                    Map
                                </Button>
                            )}
                            {decodedId > 0 && canModify && (
                                <Button size="small" variant="contained" sx={{ backgroundColor: "red" }} onClick={showDeleteConfirmation}>
                                    Delete
                                </Button>
                            )}
                        </Box>
                    </Grid>
                </Grid>
            </Box>

            {previewOnly && tempLoading && (
                <Box sx={{ display: "flex", justifyContent: "center", p: 3 }}>
                    <CircularProgress />
                </Box>
            )}

            {Number(form.type) === 1 && decodedId > 0 && !tempLoading && tempPages.length > 0 && (
                <Box px={2} pb={2} display="flex" flexDirection="column" gap={1}>
                    <DataTable
                        sx={{
                            background: "#fff",
                            borderRadius: "10px",
                            boxShadow: "0 1px 3px rgba(0,0,0,0.07), 0 4px 12px rgba(0,0,0,0.04)"
                        }}
                        data={pageGroups}
                        columns={tempPageColumns}
                    />
                    {canAdd && (
                        <Box>
                            <Button
                                size="small"
                                variant="contained"
                                color="success"
                                disabled={modifyLoading}
                                onClick={showAddPagesConfirmation}
                            >
                                Add
                            </Button>
                        </Box>
                    )}
                </Box>
            )}

            {Number(form.type) === 1 && decodedId > 0 && !tempLoading && tempPages.length === 0 && (
                <Box px={2} pb={2} display="flex" flexDirection="column" gap={1}>
                    <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                        <Typography variant="h6">Detailing Preview Images</Typography>
                    </Box>
                    {subLoading ? (
                        <Box sx={{ display: "flex", justifyContent: "center", p: 3 }}>
                            <CircularProgress />
                        </Box>
                    ) : (
                        <DataTable
                            sx={{
                                background: "#fff",
                                borderRadius: "10px",
                                boxShadow: "0 1px 3px rgba(0,0,0,0.07), 0 4px 12px rgba(0,0,0,0.04)"
                            }}
                            data={subList}
                            columns={detailingPreviewcolumn}
                        />
                    )}
                </Box>
            )}

            <Dialog open={pageViewOpen} onClose={closePageView} maxWidth="xl" fullWidth>
                <DialogTitle sx={{display:'flex',justifyContent:'space-between'}}>
                    <Box></Box>
                    <Box><IconButton onClick={closePageView}><CloseIcon /></IconButton></Box>
                </DialogTitle>
                <DialogContent  sx={{ height: "80vh", p: 0, overflow: "hidden" }}>
                    {pageViewUrl && (
                        <iframe
                            title="detailing-page"
                            src={pageViewUrl}
                            style={{ width: "100%", height: "100%", border: "none", display: "block" }}
                        />
                    )}
                </DialogContent>
                <DialogActions>
                    <Button variant="contained" color="error" onClick={closePageView}>
                        Close
                    </Button>
                </DialogActions>
            </Dialog>

            <Dialog open={subUploadOpen} onClose={closeSubUpload} 
                 PaperProps={{ sx: { maxWidth: 400 } }}  
                 maxWidth="sm" fullWidth>
                <DialogTitle>Upload Preview Image</DialogTitle>
                <DialogContent dividers>
                    <Button
                        component="label"
                        role={undefined}
                        variant="outlined"
                        color={subImgError ? "error" : "primary"}
                        tabIndex={-1}
                        startIcon={<CloudUploadIcon />}
                        sx={{
                            width: "100%",
                            maxWidth: 200,
                            justifyContent: "flex-start",
                            textTransform: "none",
                            position: "relative",
                            pr: subImgFile ? 4 : 2
                        }}
                    >
                        <Box
                            component="span"
                            sx={{
                                overflow: "hidden",
                                textOverflow: "ellipsis",
                                whiteSpace: "nowrap",
                                display: "block",
                                maxWidth: "100%"
                            }}
                        >
                            {subImgFile?.name || "Choose File"}
                        </Box>
                        <input
                            ref={subImgInputRef}
                            type="file"
                            accept="image/*"
                            onChange={handleSubImgChange}
                            style={{
                                clip: "rect(0 0 0 0)",
                                clipPath: "inset(50%)",
                                height: 1,
                                overflow: "hidden",
                                position: "absolute",
                                bottom: 0,
                                left: 0,
                                whiteSpace: "nowrap",
                                width: 1
                            }}
                        />
                        {subImgFile && (
                            <IconButton
                                size="small"
                                onClick={(e) => {
                                    e.preventDefault();
                                    e.stopPropagation();
                                    if (subImgInputRef.current) subImgInputRef.current.value = "";
                                    setSubImgFile(null);
                                    setSubImgError("");
                                    setSubImgSuccess("");
                                }}
                                sx={{
                                    position: "absolute",
                                    right: 4,
                                    top: "50%",
                                    transform: "translateY(-50%)",
                                    p: "2px",
                                    color: "grey"
                                }}
                            >
                                <CloseIcon sx={{ fontSize: 14 }} />
                            </IconButton>
                        )}
                    </Button>
                    {subImgError && (
                        <Typography sx={{ color: "#d32f2f", fontSize: "9px", mt: 0.5 }}>
                            {subImgError}
                        </Typography>
                    )}
                </DialogContent>
                <DialogActions>
                    <Button variant="contained" disabled={modifyLoading} onClick={handleSubImgClick}>
                        Upload
                    </Button>
                    <Button variant="contained" color="error" onClick={closeSubUpload}>
                        Close
                    </Button>
                </DialogActions>
            </Dialog>

            <Dialog open={previewOpen} onClose={handleClosePreview} maxWidth="lg" fullWidth>
                <DialogTitle sx={{display:'flex',justifyContent:'space-between'}}>
                  <Box></Box>
                  <Box>
                    <IconButton onClick={handleClosePreview}><CloseIcon  /></IconButton>
                  </Box>
                </DialogTitle>
                <DialogContent dividers sx={{ height: "75vh", p: 0, overflow: "hidden" }}>
                    {previewType === "pdf" && (
                        <iframe
                            title="preview"
                            src={previewUrl}
                            style={{ width: "100%", height: "100%", border: "none", display: "block" }}
                        />
                    )}
                    {previewType === "image" && (
                        <Box sx={{ display: "flex", justifyContent: "center", p: 2, height: "100%", overflow: "auto" }}>
                            <img src={previewUrl} alt={previewName} style={{ maxWidth: "100%", maxHeight: "70vh" }} />
                        </Box>
                    )}
                    {previewType === "other" && (
                        <Box sx={{ p: 3 }}>
                            <Typography>Preview is not available for this file type. Please download it instead.</Typography>
                        </Box>
                    )}
                </DialogContent>
                <DialogActions>
                    <Button variant="contained" color="error" onClick={handleClosePreview}>
                        Close
                    </Button>
                </DialogActions>
            </Dialog>

            <Dialog
                open={mapOpen}
                onClose={handleCloseMap}
                PaperProps={{ sx: { position: "absolute", top: 2 } }}
                maxWidth="lg"
                fullWidth
            >
               <DialogTitle sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", pr: 1 }}>
                    Document Detailing Mapping
                    <IconButton size="small" onClick={handleCloseMap}>
                        <CloseIcon />
                    </IconButton>
                </DialogTitle>
                <DialogContent dividers>
                    <Grid container spacing={2} sx={{ mb: 2, mt: 0 }}>
                        <Grid size={{ xs: 12, md: 3 }}>
                            <FormControl fullWidth size="small" error={Boolean(mapErrors.cat)}>
                                <InputLabel id="mapcat">Document Category *</InputLabel>
                                <Select
                                    labelId="mapcat"
                                    label="Document Category *"
                                    value={mapForm.cat}
                                    onChange={(e) => {
                                        setMapForm((prev) => ({ ...prev, cat: e.target.value, sub: 0, sort: -1 }));
                                        setMapErrors((prev) => ({ ...prev, cat: "", sub: "" }));
                                    }}
                                    MenuProps={{ PaperProps: { style: { maxHeight: 200 } } }}
                                >
                                    <MenuItem value={0}>Select Document Category</MenuItem>
                                    {mapCatOptions.map((val) => (
                                        <MenuItem value={val.id} key={val.id}>{val.doc_cat_name}</MenuItem>
                                    ))}
                                </Select>
                                {mapErrors.cat && <FormHelperText>{mapErrors.cat}</FormHelperText>}
                            </FormControl>
                        </Grid>

                        <Grid size={{ xs: 12, md: 3 }}>
                            <FormControl fullWidth size="small" error={Boolean(mapErrors.sub)}>
                                <InputLabel id="mapsub">Document Sub Category *</InputLabel>
                                <Select
                                    labelId="mapsub"
                                    label="Document Sub Category *"
                                    value={mapForm.sub}
                                    onChange={(e) => {
                                        setMapForm((prev) => ({ ...prev, sub: e.target.value, sort: -1 }));
                                        setMapErrors((prev) => ({ ...prev, sub: "" }));
                                    }}
                                    MenuProps={{ PaperProps: { style: { maxHeight: 200 } } }}
                                >
                                    <MenuItem value={0}>Select Document Sub Category</MenuItem>
                                    {mapSubOptions.map((val) => (
                                        <MenuItem value={val.id} key={val.id}>{val.doc_sub_name}</MenuItem>
                                    ))}
                                </Select>
                                {mapErrors.sub && <FormHelperText>{mapErrors.sub}</FormHelperText>}
                            </FormControl>
                        </Grid>

                        {mode === 1 && (
                            <Grid size={{ xs: 12, md: 3 }}>
                                <FormControl fullWidth size="small">
                                    <InputLabel id="maprep">Report Form</InputLabel>
                                    <Select
                                        labelId="maprep"
                                        label="Report Form"
                                        value={mapForm.rep}
                                        onChange={(e) => setMapForm((prev) => ({ ...prev, rep: e.target.value, sort: -1 }))}
                                        MenuProps={{ PaperProps: { style: { maxHeight: 200 } } }}
                                    >
                                        <MenuItem value={0}>Select Report Form</MenuItem>
                                        {mapRepOptions.map((val) => (
                                            <MenuItem value={val.Id} key={val.Id}>{val.rep_desc}</MenuItem>
                                        ))}
                                    </Select>
                                </FormControl>
                            </Grid>
                        )}

                        <Grid size={{ xs: 12, md: 3 }}>
                            <FormControl fullWidth size="small">
                                <InputLabel id="mapsort">Sorting Order</InputLabel>
                                 <Select
                                labelId="mapsort"
                                label="Sorting Order"
                                value={mapForm.sort}
                                onChange={(e) => {
                                    setMapForm((prev) => ({
                                        ...prev,
                                        sort: Number(e.target.value)
                                    }));
                                }}
                                MenuProps={{ PaperProps: { style: { maxHeight: 200 } } }}
                            >
                                <MenuItem value={-1}>Sorting Order</MenuItem>

                                {mapSortOptions.map((val) => (
                                    <MenuItem value={Number(val.id)} key={val.id}>
                                    {val.doc_sub_name}
                                    </MenuItem>
                                ))}
                            </Select>
                            </FormControl>
                        </Grid>

                        <Grid size={12}>
                            <Box sx={{ display: "flex", gap: 2 }}>
                                {mapForm.map_id === 0 ? (
                                    canAdd && (
                                        <Button size="small" variant="contained" color="success" disabled={modifyLoading} onClick={handleMapSave}>
                                            Add
                                        </Button>
                                    )
                                ) : (
                                    <>
                                        {canModify && (
                                            <Button size="small" variant="contained" color="warning" disabled={modifyLoading || !isMapChanged} onClick={handleMapSave}>
                                                Update
                                            </Button>
                                        )}
                                        <Button
                                            size="small"
                                            variant="contained"
                                            color="error"
                                            onClick={() => {
                                                setMapForm(emptyMapForm);
                                                setMapErrors(emptyMapErrors);
                                                setMapEditOrd(null);
                                            }}
                                        >
                                            Clear
                                        </Button>
                                    </>
                                )}
                            </Box>
                        </Grid>
                    </Grid>

                    {mapLoading && (
                        <Box sx={{ display: "flex", justifyContent: "center", p: 3 }}>
                            <CircularProgress />
                        </Box>
                    )}
                    {!mapLoading && <DataTable columns={Documentdetcol} data={mapViewData} />}
                </DialogContent>
                <DialogActions>
                    <Button variant="contained" color="error" onClick={handleCloseMap}>
                        Close
                    </Button>
                </DialogActions>
            </Dialog>

            <ConfirmationDialog
                open={confirmationDialog.open}
                onClose={closeConfirmationDialog}
                onConfirm={confirmationDialog.onConfirm}
                title={confirmationDialog.title}
                message={confirmationDialog.message}
                confirmText={confirmationDialog.confirmText}
                cancelText={confirmationDialog.cancelText}
                loading={modifyLoading}
                confirmColor={confirmationDialog.confirmColor}
            />
        </Layout>
    );
}

export default AddNewDetailingMRT;