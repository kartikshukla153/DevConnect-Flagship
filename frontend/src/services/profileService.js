import { API_BASE_URL } from "../config/api.js";
import axios from "axios";

const API = `${API_BASE_URL}/profile`;

const auth = {
  headers: {
    Authorization: `Bearer ${localStorage.getItem("token")}`,
  },
};

export const getMyProfile = async () => {
  const res = await axios.get(`${API}/me`, auth);
  return res.data.profile;
};