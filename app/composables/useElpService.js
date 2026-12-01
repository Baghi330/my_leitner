import { useStorage } from "@vueuse/core";

const elpApi = {
  base: {
    get_document: "elp/v1/indices/{{type_name}}/{{doc_id}}",
    update_document: "elp/v1/indices/{{type_name}}/update/{{doc_id}}",
    update_field: "elp/v1/indices/{{type_name}}/update/field/{{doc_id}}",
    compute_field: "elp/v1/indices/{{type_name}}/compute/field",
    add_document: "elp/v1/indices/{{type_name}}/insert",
    delete_document: "elp/v1/indices/{{type_name}}/delete/{{doc_id}}",
    getSchema: "elp/schema/get",
  },
  search: {
    elp_base_count: "elp/v1/indices/{{index_key}}/count",
    elp_base_search: "elp/v1/indices/{{index_key}}/search",
    elp_voice_search: "elp/voice/{{index_key}}/search",
    elp_db_search: "elp/db/indices/{{index_key}}/search",
    elp_next: "elp/v1/indices/{{index_key}}/next/{{step}}",
  },
  Info: {
    elp_get_list_Tree: "/elp/db/indices/{{index_key}}/tree",
  },
};

function cleanTextUnpermittedChars(text) {
  if (!text) return "";
  return String(text).replace(/([\x00-\x1F]|\x7F)/g, "");
}

function createHttpService() {
  const config = useRuntimeConfig();
  const baseUrlRaw = config.public.NUXT_PUBLIC_BASE_URL || "http://192.168.23.102:92/";
  const apiName = config.public.NUXT_PUBLIC_API_NAME || "api";
  const baseURL = `${baseUrlRaw.replace(/\/+$/, "")}/${apiName.replace(/^\/+/, "")}`;

  const token = useStorage("id_token", "GuestAccess");
  const getValidToken = () => {
    const raw = token.value;
    if (!raw || raw === "null" || raw === "undefined") {
      return "GuestAccess";
    }
    return raw;
  };

  const api = $fetch.create({
    baseURL,
    onRequest({ options }) {
      const auth = getValidToken();
      const headers = (options.headers ||= {});
      if (headers instanceof Headers) {
        headers.set("Authorization", auth);
      } else if (Array.isArray(headers)) {
        headers.push(["Authorization", auth]);
      } else {
        headers.Authorization = auth;
      }
    },
  });

  return {
    getRequest: (url, options = {}) => api(url, { method: "GET", ...options }),
    postRequest: (url, body, options = {}) => api(url, { method: "POST", body, ...options }),
    putRequest: (url, body, options = {}) => api(url, { method: "PUT", body, ...options }),
    patchRequest: (url, body, options = {}) => api(url, { method: "PATCH", body, ...options }),
    deleteRequest: (url, options = {}) => api(url, { method: "DELETE", ...options }),
  };
}

export function useElpService() {
  const toast = useToast();
  const config = useRuntimeConfig();
  const httpService = createHttpService();

  function getDefaultIndexKey() {
    return config.public.NUXT_PUBLIC_INDEX_KEY || "qucard";
  }

  async function createSearchRequest(
    index_key,
    textSearch,
    searchTypeKey,
    mode_url = "normal",
    filterPanel = "",
    filterExtended = "",
    offset = 0,
    limit = 10,
    field_collapse = "normal",
    sortKey = "normal",
    domainKey = "all",
    domainSchema = {},
    user_synonyms = {},
    mirror_type = "",
  ) {
    let _payload = {};
    let domain_label = "";
    let query_string = cleanTextUnpermittedChars(textSearch);

    if (!index_key) {
      index_key = getDefaultIndexKey();
    }

    let baseUrl = "";
    if (mode_url === "count") {
      baseUrl = elpApi.search.elp_base_count.replace("{{index_key}}", index_key);
    } else if (mode_url === "elp_db") {
      baseUrl = elpApi.search.elp_db_search.replace("{{index_key}}", index_key);
    } else if (mode_url === "elp_voice") {
      baseUrl = elpApi.search.elp_voice_search.replace("{{index_key}}", index_key);
    } else if (mode_url === "elp_tree") {
      baseUrl = elpApi.Info.elp_get_list_Tree.replace("{{index_key}}", index_key);
    } else {
      baseUrl = elpApi.search.elp_base_search.replace("{{index_key}}", index_key);
    }

    let sysnonymSearchQuery = "";
    if (!searchTypeKey) searchTypeKey = "normal";

    if (searchTypeKey === "synonym") {
      const newSynonym = {};
      if (user_synonyms) {
        Object.keys(user_synonyms).forEach((key) => {
          if (!("isStopWord" in user_synonyms[key] && user_synonyms[key].isStopWord)) {
            newSynonym[key] = user_synonyms[key].value;
            sysnonymSearchQuery += " " + key;
          }
        });
      }
      if (textSearch === "" || textSearch === undefined) {
        textSearch = sysnonymSearchQuery;
      }
      if (Object.keys(newSynonym).length) {
        _payload = { synonym: newSynonym };
      }
    } else if (searchTypeKey === "vector") {
      _payload = { text: query_string };
    } else if (!(textSearch === "" || textSearch === undefined)) {
      if (!domainKey) domainKey = "all";
      if (domainKey === "all") {
        if (domainSchema?.type_action) {
          const isNumberInput = /^\d+$/.test(query_string);
          if (isNumberInput && domainSchema.type_action.number) {
            const tag = domainSchema.type_action.number;
            query_string = encodeURIComponent("#") + tag + " " + query_string;
          }
        }
      } else if (domainKey !== "advance") {
        const domainItem = domainSchema?.domain?.find((item) => item.key === domainKey);
        if (domainItem) {
          domain_label = domainItem.label;
          query_string = encodeURIComponent("#") + domainItem.tag + " " + query_string;
        }
      }
    }

    let filterFull = "";
    if (searchTypeKey !== "vector" && query_string) {
      filterFull += "q=" + query_string;
    }
    filterFull += filterPanel + filterExtended;
    if (!filterFull) filterFull = "none";

    let url = baseUrl;
    const buildName = import.meta.env?.VITE_BUILD_NAME || "leitner";

    url = url.replace("{{appname}}", buildName);
    url = url.replace("{{index_key}}", index_key);
    url = url.replace("{{search_type}}", searchTypeKey);
    url = url.replace("{{sortKey}}", sortKey);
    url = url.replace("{{field_collapse}}", field_collapse);
    url = url.replace("{{offset}}", offset);
    url = url.replace("{{limit}}", limit);
    url = url.replace("{{filter}}", filterFull);

    const filters = (filterPanel + filterExtended).split("&").filter((e) => e.length);
    const filters_obj = {};
    filters.forEach((fl) => {
      const fl_items = fl.split("=");
      if (fl_items.length === 2) {
        filters_obj[fl_items[0]] = fl_items[1].includes(",")
          ? fl_items[1].split(",")
          : fl_items[1];
      }
    });

    const payload_full = {
      track_total_hits: true,
      query: query_string,
      search_type: searchTypeKey,
      filters: filters_obj,
      sort: [sortKey],
      from_: offset,
      size: limit,
      collapse_field: field_collapse,
    };

    if (_payload.synonym) {
      payload_full.user_synonyms = _payload.synonym;
    }

    return {
      url,
      payload_full,
      payload: _payload,
      sysnonymSearchQuery,
      domainLabel: domain_label,
    };
  }

  async function uepGetDataSearch({
    index_key,
    textSearch,
    searchTypeKey,
    mode_url,
    filterPanel,
    filterExtended,
    filterids,
    offset,
    limit,
    field_collapse,
    sortKey,
    domainKey,
    domainSchema,
    user_synonyms,
    mirror_type,
    synonymData,
    aggregations,
    filters,
  } = {}) {
    if (!index_key) {
      index_key = getDefaultIndexKey();
    }

    const request = await createSearchRequest(
      index_key,
      textSearch ?? "",
      searchTypeKey ?? "normal",
      mode_url ?? "elp",
      filterPanel ?? "",
      filterExtended ?? "",
      offset ?? 0,
      limit ?? 10,
      field_collapse ?? "normal",
      sortKey ?? "normal",
      domainKey ?? "all",
      domainSchema ?? {},
      user_synonyms ?? {},
      mirror_type ?? "",
    );

    const payload_full = request.payload_full;
    if (filters && typeof filters === "object") {
      payload_full.filters = {
        ...payload_full.filters,
        ...filters,
      };
    }
    if (payload_full.filters && typeof payload_full.filters === "object") {
      for (const [fKey, fVal] of Object.entries(payload_full.filters)) {
        if (typeof fVal === "boolean") {
          payload_full.filters[fKey] = fVal ? "true" : "false";
        }
      }
    }
    if (filterids?.length) {
      if (!("filters" in payload_full)) payload_full.filters = {};
      payload_full.filters.ids = filterids;
    }

    if (aggregations && Object.keys(aggregations).length) {
      payload_full.aggregation_fields = aggregations;
    }

    if (synonymData && Object.keys(synonymData).length) {
      if (synonymData.synonyms?.length > 0) {
        payload_full.synonyms = synonymData.synonyms;
      }
      if (synonymData.user_synonyms && Object.keys(synonymData.user_synonyms).length) {
        payload_full.user_synonyms = synonymData.user_synonyms;
      }
    }

    try {
      const res = await httpService.postRequest(request.url, payload_full);
      return res;
    } catch {
      return {};
    }
  }

  async function uepGetDocument(entityId, key = "") {
    if (!entityId) {
      toast.add({
        title: "خطا",
        description: "شناسه وجود ندارد",
        color: "red",
      });
      return undefined;
    }

    if (!key) {
      key = getDefaultIndexKey();
    }

    let url = elpApi.base.get_document;
    url = url.replace("{{type_name}}", key);
    url = url.replace("{{doc_id}}", entityId);

    try {
      return await httpService.getRequest(url);
    } catch {
      toast.add({
        title: "خطا",
        description: "خطا در گرفتن سند، دوباره تلاش کنید",
        color: "red",
      });
      return undefined;
    }
  }

  async function uepAddDocument(payload, key = "", by_message = false) {
    if (!payload) {
      toast.add({
        title: "خطا",
        description: "داده‌های سند برای ایجاد الزامی است",
        color: "red",
      });
      return undefined;
    }

    const doc = { document: { ...payload } };
    if (!key) {
      key = getDefaultIndexKey();
    }

    const url = elpApi.base.add_document.replace("{{type_name}}", key);

    try {
      const res = await httpService.postRequest(url, doc);
      if (by_message) {
        toast.add({
          title: "موفق",
          description: "سند جدید با موفقیت ایجاد شد.",
          color: "green",
        });
      }
      return res;
    } catch {
      toast.add({
        title: "خطا",
        description: "خطا در ایجاد سند جدید، دوباره تلاش کنید",
        color: "red",
      });
      return undefined;
    }
  }

  async function uepUpdateDocument(doc_id, payload, key = "", by_message = false) {
    if (!doc_id) return undefined;

    const doc = {
      id: doc_id,
      document: { ...payload },
    };

    if (!key) {
      key = getDefaultIndexKey();
    }

    let url = elpApi.base.update_document;
    url = url.replace("{{type_name}}", key);
    url = url.replace("{{doc_id}}", doc_id);

    try {
      const res = await httpService.postRequest(url, doc);
      if (by_message) {
        toast.add({
          title: "موفق",
          description: "سند با موفقیت بروزرسانی شد.",
          color: "green",
        });
      }
      return res;
    } catch (err) {
      toast.add({
        title: "خطا",
        description: "خطا در بروزرسانی سند " + (err?.message || ""),
        color: "red",
      });
      return undefined;
    }
  }

  async function uepUpdateField(doc_id, payload, key = "", by_message = false) {
    if (!doc_id) return undefined;
    if (!key) {
      key = getDefaultIndexKey();
    }

    let url = elpApi.base.update_field;
    url = url.replace("{{type_name}}", key);
    url = url.replace("{{doc_id}}", doc_id);

    try {
      await httpService.postRequest(url, payload);
      if (by_message) {
        toast.add({
          title: "موفق",
          description: "عملیات با موفقیت انجام شد.",
          color: "green",
        });
      }
      return true;
    } catch {
      toast.add({
        title: "خطا",
        description: "خطا در انجام عملیات، دوباره تلاش کنید",
        color: "red",
      });
      return undefined;
    }
  }

  async function uepDeleteDocument(doc_id, key = "", by_message = false) {
    if (!doc_id) return undefined;
    if (!key) {
      key = getDefaultIndexKey();
    }

    let url = elpApi.base.delete_document;
    url = url.replace("{{type_name}}", key);
    url = url.replace("{{doc_id}}", doc_id);

    try {
      await httpService.postRequest(url, {});
      if (by_message) {
        toast.add({
          title: "موفق",
          description: "عملیات با موفقیت انجام شد.",
          color: "green",
        });
      }
      return true;
    } catch {
      toast.add({
        title: "خطا",
        description: "خطا در انجام عملیات، دوباره تلاش کنید",
        color: "red",
      });
      return undefined;
    }
  }

  return {
    createSearchRequest,
    uepGetDataSearch,
    uepGetDocument,
    uepAddDocument,
    uepUpdateDocument,
    uepUpdateField,
    uepDeleteDocument,
  };
}
