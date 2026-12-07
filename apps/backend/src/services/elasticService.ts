import { elasticClient } from "../config/elastic";
import { RamRepository } from "../repositories/ramRepository";
import { PaginatedResponse } from "@ram-catalog/shared";

export interface RamSearchParams {
  search?: string;
  manufacturer_ids?: number[] | string;
  type_ids?: number[] | string;
  form_factor_ids?: number[] | string;
  capacities?: number[] | string;
  frequencies?: number[] | string;
  cas_latencies?: number[] | string;
  bool_features?: string[] | string;
  extra_features?: Record<string, string[]> | string;
  page?: number | string;
  limit?: number | string;
}

export class ElasticService {
  private readonly INDEX_NAME = "ram_models";
  private ramRepo: RamRepository;

  constructor() {
    this.ramRepo = new RamRepository();
  }

  async createIndexIfNotExists() {
    try {
      const indexExists = await elasticClient.indices.exists({
        index: this.INDEX_NAME,
      });

      if (!indexExists) {
        await elasticClient.indices.create({
          index: this.INDEX_NAME,
          body: {
            mappings: {
              properties: {
                ram_id: { type: "integer" },
                manufacturer_id: { type: "integer" },
                type_id: { type: "integer" },
                form_factor_id: { type: "integer" },
                manufacturer_name: {
                  type: "text",
                  fields: { keyword: { type: "keyword" } },
                },
                type_name: {
                  type: "text",
                  fields: { keyword: { type: "keyword" } },
                },
                form_factor_name: {
                  type: "text",
                  fields: { keyword: { type: "keyword" } },
                },
                model_name: {
                  type: "text",
                  fields: { keyword: { type: "keyword" } },
                },
                description: {
                  type: "text",
                  fields: { keyword: { type: "keyword", ignore_above: 256 } },
                },
                capacity_gb: { type: "integer" },
                frequency_mhz: { type: "integer" },
                cas_latency: { type: "integer" },
                extra_features: { type: "object" },
                image_url: { type: "keyword", index: false },
              },
            },
          },
        });
        console.log(
          `✅ Індекс "${this.INDEX_NAME}" успішно створено в Elasticsearch`,
        );
      } else {
        console.log(`ℹ️ Індекс "${this.INDEX_NAME}" вже існує в Elasticsearch`);
      }
    } catch (error) {
      console.error("❌ Помилка при створенні індексу Elasticsearch:", error);
    }
  }

  async syncData() {
    try {
      const allRamModels = await this.ramRepo.findAll();

      if (allRamModels.length === 0) {
        console.log(
          "ℹ️ В базі PostgreSQL немає моделей ОЗП для синхронізації.",
        );
        return;
      }

      const operations = allRamModels.flatMap((doc) => [
        { index: { _index: this.INDEX_NAME, _id: doc.ram_id.toString() } },
        {
          ram_id: doc.ram_id,
          manufacturer_id: doc.manufacturer_id,
          type_id: doc.type_id,
          form_factor_id: doc.form_factor_id,
          manufacturer_name: doc.manufacturer_name,
          type_name: doc.type_name,
          form_factor_name: doc.form_factor_name,
          model_name: doc.model_name,
          capacity_gb: doc.capacity_gb,
          frequency_mhz: doc.frequency_mhz,
          cas_latency: doc.cas_latency != null ? Number(doc.cas_latency) : null,
          description: doc.description,
          extra_features: doc.extra_features,
          image_url: doc.image_url,
        },
      ]);

      const bulkResponse = await elasticClient.bulk({
        refresh: true,
        operations,
      });

      if (bulkResponse.errors) {
        console.error(
          "❌ Виникли помилки під час Bulk-вставки в Elasticsearch.",
        );
      } else {
        console.log(
          `✅ Успішно синхронізовано ${allRamModels.length} моделей ОЗП в Elasticsearch`,
        );
      }
    } catch (error) {
      console.error("❌ Помилка синхронізації з Elasticsearch:", error);
    }
  }

  async addOrUpdateDocument(doc: any) {
    try {
      await elasticClient.index({
        index: this.INDEX_NAME,
        id: doc.ram_id.toString(),
        document: {
          ram_id: doc.ram_id,
          manufacturer_id: doc.manufacturer_id,
          type_id: doc.type_id,
          form_factor_id: doc.form_factor_id,
          manufacturer_name: doc.manufacturer_name,
          type_name: doc.type_name,
          form_factor_name: doc.form_factor_name,
          model_name: doc.model_name,
          capacity_gb: doc.capacity_gb,
          frequency_mhz: doc.frequency_mhz,
          cas_latency: doc.cas_latency != null ? Number(doc.cas_latency) : null,
          description: doc.description,
          extra_features: doc.extra_features,
          image_url: doc.image_url,
        },
        refresh: true,
      });
    } catch (error) {
      console.error(
        `❌ Помилка додавання документу ${doc.ram_id} в Elasticsearch:`,
        error,
      );
    }
  }

  async deleteDocument(id: number) {
    try {
      await elasticClient.delete({
        index: this.INDEX_NAME,
        id: id.toString(),
        refresh: true,
      });
    } catch (error: any) {
      if (error.meta?.statusCode !== 404) {
        console.error(
          `❌ Помилка видалення документу ${id} з Elasticsearch:`,
          error,
        );
      }
    }
  }

  async deleteByManufacturerId(manufacturerId: number) {
    try {
      await elasticClient.deleteByQuery({
        index: this.INDEX_NAME,
        refresh: true,
        query: {
          term: {
            manufacturer_id: manufacturerId,
          },
        },
      });
    } catch (error) {
      console.error(
        `❌ Помилка видалення моделей виробника ${manufacturerId} з Elasticsearch:`,
        error,
      );
    }
  }

  async deleteByTypeId(typeId: number) {
    try {
      await elasticClient.deleteByQuery({
        index: this.INDEX_NAME,
        refresh: true,
        query: {
          term: {
            type_id: typeId,
          },
        },
      });
    } catch (error) {
      console.error(
        `❌ Помилка видалення моделей стандарту ${typeId} з Elasticsearch:`,
        error,
      );
    }
  }

  async deleteByFormFactorId(formFactorId: number) {
    try {
      await elasticClient.deleteByQuery({
        index: this.INDEX_NAME,
        refresh: true,
        query: {
          term: {
            form_factor_id: formFactorId,
          },
        },
      });
    } catch (error) {
      console.error(
        `❌ Помилка видалення моделей формфактора ${formFactorId} з Elasticsearch:`,
        error,
      );
    }
  }

  async searchWithFilters(
    filters: RamSearchParams,
  ): Promise<PaginatedResponse<any>> {
    const page = Math.max(1, Number(filters.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(filters.limit) || 12));
    const from = (page - 1) * limit;

    try {
      const filterConditions: any[] = [];

      const manufacturerIds = this.parseNumberArray(filters.manufacturer_ids);
      if (manufacturerIds.length > 0) {
        filterConditions.push({ terms: { manufacturer_id: manufacturerIds } });
      }

      const typeIds = this.parseNumberArray(filters.type_ids);
      if (typeIds.length > 0) {
        filterConditions.push({ terms: { type_id: typeIds } });
      }

      const formFactorIds = this.parseNumberArray(filters.form_factor_ids);
      if (formFactorIds.length > 0) {
        filterConditions.push({ terms: { form_factor_id: formFactorIds } });
      }

      const capacities = this.parseNumberArray(filters.capacities);
      if (capacities.length > 0) {
        filterConditions.push({ terms: { capacity_gb: capacities } });
      }

      const frequencies = this.parseNumberArray(filters.frequencies);
      if (frequencies.length > 0) {
        filterConditions.push({ terms: { frequency_mhz: frequencies } });
      }

      const casLatencies = this.parseNumberArray(filters.cas_latencies);
      if (casLatencies.length > 0) {
        filterConditions.push({ terms: { cas_latency: casLatencies } });
      }

      if (filters.bool_features) {
        const boolKeys = Array.isArray(filters.bool_features)
          ? filters.bool_features
          : String(filters.bool_features).split(",");

        boolKeys.forEach((key: string) => {
          if (!key.trim()) return;
          filterConditions.push({
            bool: {
              should: [
                { term: { [`extra_features.${key}`]: true } },
                { term: { [`extra_features.${key}.keyword`]: "Є" } },
                { term: { [`extra_features.${key}.keyword`]: "Так" } },
              ],
              minimum_should_match: 1,
            },
          });
        });
      }

      if (filters.extra_features) {
        const extraObj: Record<string, string[]> =
          typeof filters.extra_features === "string"
            ? JSON.parse(filters.extra_features)
            : filters.extra_features;

        Object.entries(extraObj).forEach(([key, values]) => {
          if (Array.isArray(values) && values.length > 0) {
            filterConditions.push({
              terms: { [`extra_features.${key}.keyword`]: values },
            });
          }
        });
      }

      let mustCondition: any = { match_all: {} };

      if (filters.search && String(filters.search).trim() !== "") {
        mustCondition = {
          bool: {
            should: [
              {
                multi_match: {
                  query: filters.search,
                  fields: [
                    "model_name^3",
                    "manufacturer_name^2",
                    "type_name",
                    "form_factor_name",
                    "description",
                  ],
                  fuzziness: "AUTO",
                },
              },
              {
                multi_match: {
                  query: filters.search,
                  type: "phrase_prefix",
                  fields: [
                    "model_name^3",
                    "manufacturer_name^2",
                    "type_name",
                    "form_factor_name",
                    "description",
                  ],
                },
              },
            ],
            minimum_should_match: 1,
          },
        };
      }

      const result = await elasticClient.search({
        index: this.INDEX_NAME,
        body: {
          from,
          size: limit,
          track_total_hits: true,
          query: {
            bool: {
              must: mustCondition,
              filter: filterConditions,
            },
          },
          sort: filters.search ? [] : [{ ram_id: { order: "desc" } }],
        },
      });

      const total =
        typeof result.hits.total === "number"
          ? result.hits.total
          : (result.hits.total?.value ?? 0);

      const items = result.hits.hits.map((hit) => hit._source);

      return {
        items,
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      };
    } catch (error) {
      console.warn(
        "⚠️ Elasticsearch недоступний, виконується fallback-пошук у PostgreSQL:",
        error,
      );
      return this.fallbackSearchInPostgres(filters, page, limit);
    }
  }

  private async fallbackSearchInPostgres(
    filters: RamSearchParams,
    page: number,
    limit: number,
  ): Promise<PaginatedResponse<any>> {
    const allItems = await this.ramRepo.findAll();

    const manufacturerIds = this.parseNumberArray(filters.manufacturer_ids);
    const typeIds = this.parseNumberArray(filters.type_ids);
    const formFactorIds = this.parseNumberArray(filters.form_factor_ids);
    const capacities = this.parseNumberArray(filters.capacities);
    const frequencies = this.parseNumberArray(filters.frequencies);
    const casLatencies = this.parseNumberArray(filters.cas_latencies);

    const boolKeys = filters.bool_features
      ? (Array.isArray(filters.bool_features)
          ? filters.bool_features
          : String(filters.bool_features).split(",")
        )
          .map((k) => k.trim())
          .filter(Boolean)
      : [];

    let extraObj: Record<string, string[]> = {};
    if (filters.extra_features) {
      try {
        extraObj =
          typeof filters.extra_features === "string"
            ? JSON.parse(filters.extra_features)
            : filters.extra_features;
      } catch {
        extraObj = {};
      }
    }

    const searchQuery = filters.search
      ? String(filters.search).trim().toLowerCase()
      : "";

    const filtered = allItems.filter((item: any) => {
      if (
        manufacturerIds.length > 0 &&
        !manufacturerIds.includes(Number(item.manufacturer_id))
      ) {
        return false;
      }
      if (typeIds.length > 0 && !typeIds.includes(Number(item.type_id))) {
        return false;
      }
      if (
        formFactorIds.length > 0 &&
        !formFactorIds.includes(Number(item.form_factor_id))
      ) {
        return false;
      }
      if (
        capacities.length > 0 &&
        !capacities.includes(Number(item.capacity_gb))
      ) {
        return false;
      }
      if (
        frequencies.length > 0 &&
        !frequencies.includes(Number(item.frequency_mhz))
      ) {
        return false;
      }
      if (
        casLatencies.length > 0 &&
        !casLatencies.includes(Number(item.cas_latency))
      ) {
        return false;
      }

      const itemExtra = item.extra_features || {};

      for (const key of boolKeys) {
        const val = itemExtra[key];
        if (val !== true && val !== "Є" && val !== "Так") {
          return false;
        }
      }

      for (const [key, allowedValues] of Object.entries(extraObj)) {
        if (Array.isArray(allowedValues) && allowedValues.length > 0) {
          if (!allowedValues.includes(String(itemExtra[key] ?? ""))) {
            return false;
          }
        }
      }

      if (searchQuery) {
        const haystack = [
          item.model_name,
          item.manufacturer_name,
          item.type_name,
          item.form_factor_name,
          item.description,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();

        if (!haystack.includes(searchQuery)) {
          return false;
        }
      }

      return true;
    });

    const total = filtered.length;
    const from = (page - 1) * limit;
    const items = filtered.slice(from, from + limit);

    return {
      items,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  async updateVendorInElastic(manufacturerId: number, newName: string) {
    try {
      await elasticClient.updateByQuery({
        index: this.INDEX_NAME,
        refresh: true,
        query: {
          term: {
            manufacturer_id: manufacturerId,
          },
        },
        script: {
          lang: "painless",
          source: "ctx._source.manufacturer_name = params.newName",
          params: { newName },
        },
      });
    } catch (error) {
      console.error(
        `❌ Помилка оновлення виробника ${manufacturerId} в Elasticsearch:`,
        error,
      );
    }
  }

  async updateMemoryTypeInElastic(typeId: number, newTypeName: string) {
    try {
      await elasticClient.updateByQuery({
        index: this.INDEX_NAME,
        refresh: true,
        query: {
          term: {
            type_id: typeId,
          },
        },
        script: {
          lang: "painless",
          source: "ctx._source.type_name = params.newTypeName",
          params: { newTypeName },
        },
      });
    } catch (error) {
      console.error(
        `❌ Помилка оновлення стандарту ${typeId} в Elasticsearch:`,
        error,
      );
    }
  }

  async updateFormFactorInElastic(
    formFactorId: number,
    newFormFactorName: string,
  ) {
    try {
      await elasticClient.updateByQuery({
        index: this.INDEX_NAME,
        refresh: true,
        query: {
          term: {
            form_factor_id: formFactorId,
          },
        },
        script: {
          lang: "painless",
          source: "ctx._source.form_factor_name = params.newFormFactorName",
          params: { newFormFactorName },
        },
      });
    } catch (error) {
      console.error(
        `❌ Помилка оновлення формфактора ${formFactorId} в Elasticsearch:`,
        error,
      );
    }
  }

  private parseNumberArray(val: any): number[] {
    if (!val) return [];
    const arr = Array.isArray(val) ? val : String(val).split(",");
    return arr.map(Number).filter((n) => !isNaN(n));
  }

  async init() {
    await this.createIndexIfNotExists();
    await this.syncData();
  }
}