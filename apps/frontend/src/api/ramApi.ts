import type {
  RamModel,
  Manufacturer,
  MemoryType,
  FormFactor,
} from "@ram-catalog/shared";

const API_PREFIX = "/api";

export interface RamFilters {
  manufacturer_ids?: number[];
  type_ids?: number[];
  form_factor_ids?: number[];
  capacities?: number[];
  frequencies?: number[];
  cas_latencies?: number[];
  bool_features?: string[];
  extra_features?: Record<string, string[]>;
  search?: string;
  page?: number;
  limit?: number;
}

export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export const ramApi = {
  // --- GET ЗАПИТИ (ОТРИМАННЯ ДАНИХ) ---

  getModels: async (
    filters?: RamFilters,
  ): Promise<PaginatedResponse<RamModel>> => {
    const params = new URLSearchParams();

    if (filters) {
      if (filters.page) params.append("page", String(filters.page));
      if (filters.limit) params.append("limit", String(filters.limit));
      if (filters.search?.trim()) params.append("search", filters.search.trim());
      if (filters.manufacturer_ids?.length)
        params.append("manufacturer_ids", filters.manufacturer_ids.join(","));
      if (filters.type_ids?.length)
        params.append("type_ids", filters.type_ids.join(","));
      if (filters.form_factor_ids?.length)
        params.append("form_factor_ids", filters.form_factor_ids.join(","));
      if (filters.capacities?.length)
        params.append("capacities", filters.capacities.join(","));
      if (filters.frequencies?.length)
        params.append("frequencies", filters.frequencies.join(","));
      if (filters.cas_latencies?.length)
        params.append("cas_latencies", filters.cas_latencies.join(","));
      if (filters.bool_features?.length)
        params.append("bool_features", filters.bool_features.join(","));
      if (
        filters.extra_features &&
        Object.keys(filters.extra_features).length > 0
      ) {
        params.append("extra_features", JSON.stringify(filters.extra_features));
      }
    }

    const queryStr = params.toString() ? `?${params.toString()}` : "";
    const response = await fetch(`${API_PREFIX}/ram${queryStr}`);

    if (!response.ok) {
      throw new Error("Не вдалося завантажити каталог моделей ОЗП");
    }

    return response.json();
  },

  getModelById: async (id: number): Promise<RamModel> => {
    const response = await fetch(`${API_PREFIX}/ram/${id}`);
    if (!response.ok) {
      throw new Error("Модель ОЗП не знайдено");
    }
    return response.json();
  },

  getManufacturers: async (): Promise<Manufacturer[]> => {
    const res = await fetch(`${API_PREFIX}/manufacturers`);

    if (!res.ok) {
      const text = await res.text();
      console.error("Помилка від сервера:", text);
      throw new Error(`Не вдалося завантажити ключі (статус ${res.status})`);
    }
    return res.json();
  },

  getMemoryTypes: async (): Promise<MemoryType[]> => {
    const response = await fetch(`${API_PREFIX}/memoryTypes`);
    if (!response.ok) {
      throw new Error("Не вдалося завантажити стандарти пам'яті");
    }
    return response.json();
  },

  getFormFactors: async (): Promise<FormFactor[]> => {
    const response = await fetch(`${API_PREFIX}/formFactors`);
    if (!response.ok) {
      throw new Error("Не вдалося завантажити формфактори");
    }
    return response.json();
  },

  getFeatureKeys: async (): Promise<string[]> => {
    const res = await fetch(`${API_PREFIX}/ram/keys`);

    if (!res.ok) throw new Error("Не вдалося завантажити ключі");
    return res.json();
  },

  // --- POST ЗАПИТИ (СТВОРЕННЯ ДАНИХ) ---

  createModel: async (newModel: Omit<RamModel, "ram_id">, token: string) => {
    const response = await fetch(`${API_PREFIX}/ram`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(newModel),
    });

    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.error || "Помилка при створенні моделі ОЗП");
    }

    return { success: true, message: "Модель ОЗП успішно додано!", data };
  },

  createManufacturer: async (
    newMan: Omit<Manufacturer, "manufacturer_id">,
    token: string,
  ) => {
    const response = await fetch(`${API_PREFIX}/manufacturers`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(newMan),
    });

    const data = await response.json();
    if (!response.ok)
      throw new Error(data.error || "Помилка при додаванні виробника");
    return {
      success: true,
      message: "Виробника успішно додано в довідник!",
      data,
    };
  },

  createMemoryType: async (
    newType: Omit<MemoryType, "type_id">,
    token: string,
  ) => {
    const response = await fetch(`${API_PREFIX}/memoryTypes`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(newType),
    });

    const data = await response.json();
    if (!response.ok)
      throw new Error(data.error || "Помилка при створенні стандарту пам'яті");
    return {
      success: true,
      message: "Стандарт пам'яті успішно створено!",
      data,
    };
  },

  createFormFactor: async (
    newForm: Omit<FormFactor, "form_factor_id">,
    token: string,
  ) => {
    const response = await fetch(`${API_PREFIX}/formFactors`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(newForm),
    });

    const data = await response.json();
    if (!response.ok)
      throw new Error(data.error || "Помилка при додаванні формфактора");
    return { success: true, message: "Формфактор успішно додано!", data };
  },

  // --- PUT ЗАПИТИ (ОНОВЛЕННЯ) ---

  updateModel: async (
    id: number,
    updatedModel: Partial<RamModel>,
    token: string,
  ) => {
    const response = await fetch(`${API_PREFIX}/ram/${id}`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(updatedModel),
    });

    const data = await response.json();
    if (!response.ok)
      throw new Error(data.error || "Помилка при оновленні моделі");
    return { success: true, message: "Модель успішно оновлено!", data };
  },

  updateManufacturer: async (
    id: number,
    updatedMan: Partial<Manufacturer>,
    token: string,
  ) => {
    const response = await fetch(`${API_PREFIX}/manufacturers/${id}`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(updatedMan),
    });

    const data = await response.json();
    if (!response.ok)
      throw new Error(data.error || "Помилка при оновленні виробника");
    return { success: true, message: "Виробника успішно оновлено!", data };
  },

  updateMemoryType: async (
    id: number,
    updatedType: Partial<MemoryType>,
    token: string,
  ) => {
    const response = await fetch(`${API_PREFIX}/memoryTypes/${id}`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(updatedType),
    });

    const data = await response.json();
    if (!response.ok)
      throw new Error(data.error || "Помилка при оновленні стандарту");
    return { success: true, message: "Стандарт успішно оновлено!", data };
  },

  updateFormFactor: async (
    id: number,
    updatedForm: Partial<FormFactor>,
    token: string,
  ) => {
    const response = await fetch(`${API_PREFIX}/formFactors/${id}`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(updatedForm),
    });

    const data = await response.json();
    if (!response.ok)
      throw new Error(data.error || "Помилка при оновленні формфактора");
    return { success: true, message: "Формфактор успішно оновлено!", data };
  },

  // --- DELETE ЗАПИТИ (ВИДАЛЕННЯ) ---

  deleteModel: async (id: number, token: string) => {
    const response = await fetch(`${API_PREFIX}/ram/${id}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${token}` },
    });

    if (!response.ok) {
      const data = await response.json().catch(() => ({}));
      throw new Error(data.error || "Помилка при видаленні моделі");
    }
    return { success: true, message: "Модель успішно видалено!" };
  },

  deleteManufacturer: async (id: number, token: string) => {
    const response = await fetch(`${API_PREFIX}/manufacturers/${id}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${token}` },
    });

    if (!response.ok) {
      const data = await response.json().catch(() => ({}));
      throw new Error(data.error || "Помилка при видаленні виробника");
    }
    return { success: true, message: "Виробника успішно видалено!" };
  },

  deleteMemoryType: async (id: number, token: string) => {
    const response = await fetch(`${API_PREFIX}/memoryTypes/${id}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${token}` },
    });

    if (!response.ok) {
      const data = await response.json().catch(() => ({}));
      throw new Error(data.error || "Помилка при видаленні стандарту");
    }
    return { success: true, message: "Стандарт успішно видалено!" };
  },

  deleteFormFactor: async (id: number, token: string) => {
    const response = await fetch(`${API_PREFIX}/formFactors/${id}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${token}` },
    });

    if (!response.ok) {
      const data = await response.json().catch(() => ({}));
      throw new Error(data.error || "Помилка при видаленні формфактора");
    }
    return { success: true, message: "Формфактор успішно видалено!" };
  },

  getFeatureDefinitions: async () => {
    const res = await fetch(`${API_PREFIX}/features`);
    if (!res.ok)
      throw new Error("Помилка завантаження довідника характеристик");
    return res.json();
  },

  createFeatureDefinition: async (newFeature: any, token: string) => {
    const response = await fetch(`${API_PREFIX}/features`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(newFeature),
    });

    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.error || "Помилка при створенні характеристики");
    }
    return { success: true, message: "Характеристику успішно додано!", data };
  },

  updateFeatureDefinition: async (
    id: number,
    updatedFeature: any,
    token: string,
  ) => {
    const response = await fetch(`${API_PREFIX}/features/${id}`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(updatedFeature),
    });

    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.error || "Помилка при оновленні характеристики");
    }
    return { success: true, message: "Характеристику успішно оновлено!", data };
  },

  deleteFeatureDefinition: async (id: number, token: string) => {
    const response = await fetch(`${API_PREFIX}/features/${id}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${token}` },
    });

    if (!response.ok) {
      const data = await response.json().catch(() => ({}));
      throw new Error(data.error || "Помилка при видаленні характеристики");
    }
    return { success: true, message: "Характеристику успішно видалено!" };
  },
};
