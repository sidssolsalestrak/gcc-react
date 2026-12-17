import { useEffect, useState, useRef } from "react";
import { GoogleMap, useJsApiLoader, Marker } from "@react-google-maps/api";
import { Box, Typography, CircularProgress, TextField, InputAdornment } from "@mui/material";
import SearchIcon from "@mui/icons-material/Search";
import { GOOGLE_MAPS_LIBRARIES } from "../../utils/googleMapsConfig";

const DEFAULT_LAT = 19.076090;
const DEFAULT_LNG = 72.877426;

export function LocationTaggingMap({ initialLat, initialLng, initialAddress = "", onLocationSelect }) {
  const [markerPos, setMarkerPos] = useState(null);
  const [center, setCenter] = useState({ lat: DEFAULT_LAT, lng: DEFAULT_LNG });
  const [searchValue, setSearchValue] = useState(initialAddress || "");
  const mapRef = useRef(null);
  const inputRef = useRef(null);
  const autocompleteRef = useRef(null);
  const lastEmittedRef = useRef("");
  const onSelectRef = useRef(onLocationSelect);
  onSelectRef.current = onLocationSelect;

  const { isLoaded, loadError } = useJsApiLoader({
    googleMapsApiKey: process.env.REACT_APP_API_KEY,
    libraries: GOOGLE_MAPS_LIBRARIES,
  });

  const parsedLat = parseFloat(initialLat);
  const parsedLng = parseFloat(initialLng);

  const hasValidCoords =
    !isNaN(parsedLat) && parsedLat !== 0 &&
    !isNaN(parsedLng) && parsedLng !== 0;

  useEffect(() => {
    if (!isLoaded) return;

    if (hasValidCoords) {
      if (lastEmittedRef.current === `${parsedLat},${parsedLng}`) return;

      const pos = { lat: parsedLat, lng: parsedLng };

      setMarkerPos(pos);
      setCenter(pos);

      if (mapRef.current) {
        mapRef.current.panTo(pos);
        mapRef.current.setZoom(14);
      }

      if (initialAddress) {
        lastEmittedRef.current = `${parsedLat},${parsedLng}`;
        setSearchValue(initialAddress);
        if (onSelectRef.current) onSelectRef.current(String(parsedLat), String(parsedLng), initialAddress);
        return;
      }

      new window.google.maps.Geocoder().geocode({ location: pos }, (results, status) => {
        const address = status === "OK" && results && results[0] ? results[0].formatted_address : "";
        lastEmittedRef.current = `${parsedLat},${parsedLng}`;
        setSearchValue(address);
        if (onSelectRef.current) onSelectRef.current(String(parsedLat), String(parsedLng), address);
      });
    } else {
      const defaultPos = { lat: DEFAULT_LAT, lng: DEFAULT_LNG };
      setCenter(defaultPos);
      setMarkerPos(null);
      setSearchValue("");

      if (mapRef.current) {
        mapRef.current.panTo(defaultPos);
      }
    }
  }, [isLoaded, initialLat, initialLng]);

  useEffect(() => {
    if (!isLoaded || !inputRef.current) return;
    if (!window.google || !window.google.maps || !window.google.maps.places) return;
    if (autocompleteRef.current) return;

    const autocomplete = new window.google.maps.places.Autocomplete(inputRef.current, {
      fields: ["geometry", "formatted_address", "name"],
    });

    autocompleteRef.current = autocomplete;

    const listener = autocomplete.addListener("place_changed", () => {
      const place = autocomplete.getPlace();

      if (!place || !place.geometry || !place.geometry.location) return;

      const newLat = place.geometry.location.lat();
      const newLng = place.geometry.location.lng();
      const pos = { lat: newLat, lng: newLng };
      const address = place.formatted_address || place.name || "";

      lastEmittedRef.current = `${newLat},${newLng}`;
      setMarkerPos(pos);
      setCenter(pos);
      setSearchValue(address);

      if (mapRef.current) {
        mapRef.current.panTo(pos);
        mapRef.current.setZoom(16);
      }

      if (onSelectRef.current) onSelectRef.current(String(newLat), String(newLng), address);
    });

    return () => {
      window.google.maps.event.removeListener(listener);
      autocompleteRef.current = null;
    };
  }, [isLoaded]);

  const handleMapClick = (e) => {
    const newLat = e.latLng.lat();
    const newLng = e.latLng.lng();
    const pos = { lat: newLat, lng: newLng };
    lastEmittedRef.current = `${newLat},${newLng}`;
    setMarkerPos(pos);
    setCenter(pos);

    new window.google.maps.Geocoder().geocode({ location: pos }, (results, status) => {
      const address = status === "OK" && results && results[0] ? results[0].formatted_address : "";
      setSearchValue(address);
      if (onSelectRef.current) onSelectRef.current(String(newLat), String(newLng), address);
    });
  };

  if (loadError) return (
    <Box sx={{ p: 2, color: "red", fontSize: "12px" }}>
      Failed to load Google Maps: {loadError.message}
    </Box>
  );

  if (!isLoaded) return (
    <Box display="flex" justifyContent="center" alignItems="center" p={3} gap={1}>
      <CircularProgress size={20} />
      <Typography sx={{ fontSize: "12px" }}>Loading map…</Typography>
    </Box>
  );

  return (
    <Box>
      <style>{`
        .pac-container {
          z-index: 1400 !important;
        }
      `}</style>

      <Box sx={{ px: 2, py: 1.5, bgcolor: "#fff", borderBottom: "1px solid #eee" }}>
        <TextField
          fullWidth
          size="small"
          placeholder="Search for an address to tag..."
          value={searchValue}
          onChange={(e) => setSearchValue(e.target.value)}
          inputRef={inputRef}
          InputProps={{
            startAdornment: (
              <InputAdornment position="start">
                <SearchIcon sx={{ fontSize: 18, color: "#888" }} />
              </InputAdornment>
            ),
          }}
        />
      </Box>

      <Typography sx={{ fontSize: "12px", color: "#666", px: 2, py: 1, bgcolor: "#f5f5f5" }}>
        📍 Search an address above, or click anywhere on the map to tag the location
      </Typography>

      <GoogleMap
        mapContainerStyle={{ width: "100%", height: "400px" }}
        center={center}
        zoom={12}
        options={{
          mapTypeId: "roadmap",
          mapTypeControl: true,
          streetViewControl: true,
          fullscreenControl: true,
        }}
        onLoad={(map) => {
          mapRef.current = map;
          if (hasValidCoords) {
            map.panTo({ lat: parsedLat, lng: parsedLng });
            map.setZoom(14);
          }
        }}
        onClick={handleMapClick}
      >
        {markerPos && (
          <Marker
            position={markerPos}
            icon={{ url: "https://maps.google.com/mapfiles/ms/icons/green-dot.png" }}
            title="Selected Location"
          />
        )}
      </GoogleMap>
    </Box>
  );
}