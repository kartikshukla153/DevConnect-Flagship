import User from "../models/User.js";
import Post from "../models/post.js";
import Project from "../models/project.js";
import {
  DEFAULT_SEARCH_PAGE_SIZE,
  escapeRegex,
  getSearchPagination,
  getSearchTerm,
} from "../utils/searchSecurity.js";

const buildPagedResponse = ({ page, limit, total, items, key }) => ({
  success: true,
  page,
  limit,
  total,
  totalPages: Math.max(Math.ceil(total / limit), 1),
  count: items.length,
  [key]: items,
});

/** Search only public developer fields. Account email, roles, relationship
 * arrays and other internal User properties must never be returned here. */
export const searchUsers = async (req, res) => {
  try {
    const term = getSearchTerm(req.query.query);
    const skill = getSearchTerm(req.query.skill);
    const location = getSearchTerm(req.query.location);
    const { page, limit, skip } = getSearchPagination(req.query);
    const filters = {};

    if (term) {
      filters.$text = { $search: term };
    }

    if (skill) {
      filters.skills = new RegExp(escapeRegex(skill), "i");
    }

    if (location) {
      filters.location = new RegExp(escapeRegex(location), "i");
    }

    const [total, users] = await Promise.all([
      User.countDocuments(filters),
      User.find(filters)
        .select("name profilePicture bio skills location github linkedin isOnline lastSeen createdAt")
        .sort(term
          ? { score: { $meta: "textScore" }, createdAt: -1, _id: -1 }
          : { createdAt: -1, _id: -1 }
        )
        .skip(skip)
        .limit(limit)
        .lean(),
    ]);

    return res.status(200).json(
      buildPagedResponse({ page, limit, total, items: users, key: "users" })
    );
  } catch (error) {
    console.error("SEARCH USERS ERROR:", {
      name: error?.name,
      code: error?.code,
    });
    return res.status(500).json({
      success: false,
      message: "Unable to search developers right now.",
    });
  }
};

export const searchPosts = async (req, res) => {
  try {
    const term = getSearchTerm(req.query.query);
    if (!term) {
      return res.status(200).json(
        buildPagedResponse({ page: 1, limit: DEFAULT_SEARCH_PAGE_SIZE, total: 0, items: [], key: "posts" })
      );
    }

    const { page, limit, skip } = getSearchPagination(req.query);
    const filter = { $text: { $search: term } };
    const [total, posts] = await Promise.all([
      Post.countDocuments(filter),
      Post.find(filter)
        .populate("user", "name profilePicture avatar")
        .sort({ score: { $meta: "textScore" }, createdAt: -1, _id: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
    ]);

    return res.status(200).json(
      buildPagedResponse({ page, limit, total, items: posts, key: "posts" })
    );
  } catch (error) {
    console.error("SEARCH POSTS ERROR:", {
      name: error?.name,
      code: error?.code,
    });
    return res.status(500).json({
      success: false,
      message: "Unable to search posts right now.",
    });
  }
};

export const searchProjects = async (req, res) => {
  try {
    const term = getSearchTerm(req.query.query);
    if (!term) {
      return res.status(200).json(
        buildPagedResponse({ page: 1, limit: DEFAULT_SEARCH_PAGE_SIZE, total: 0, items: [], key: "projects" })
      );
    }

    const { page, limit, skip } = getSearchPagination(req.query);
    const filter = { $text: { $search: term } };

    const [total, projects] = await Promise.all([
      Project.countDocuments(filter),
      Project.find(filter)
        .select("title description overview techStack rolesNeeded status creator createdAt updatedAt")
        .populate("creator", "name profilePicture")
        .sort({ score: { $meta: "textScore" }, createdAt: -1, _id: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
    ]);

    return res.status(200).json(
      buildPagedResponse({ page, limit, total, items: projects, key: "projects" })
    );
  } catch (error) {
    console.error("SEARCH PROJECTS ERROR:", {
      name: error?.name,
      code: error?.code,
    });
    return res.status(500).json({
      success: false,
      message: "Unable to search projects right now.",
    });
  }
};

export const discoverDevelopers = async (req, res) => {
  try {
    const developers = await User.find({ _id: { $ne: req.user._id } })
      .select("name profilePicture bio skills location github linkedin isOnline lastSeen createdAt")
      .sort({ createdAt: -1, _id: -1 })
      .limit(DEFAULT_SEARCH_PAGE_SIZE)
      .lean();

    return res.status(200).json({
      success: true,
      count: developers.length,
      developers,
    });
  } catch (error) {
    console.error("DISCOVER DEVELOPERS ERROR:", {
      name: error?.name,
      code: error?.code,
    });
    return res.status(500).json({
      success: false,
      message: "Unable to discover developers right now.",
    });
  }
};
