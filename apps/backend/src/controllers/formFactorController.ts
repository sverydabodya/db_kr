import { Request, Response } from "express";
import { FormFactorRepository } from "../repositories/formFactorRepository";
import { redisClient } from "../config/redis";
import { ElasticService } from "../services/elasticService";

export class FormFactorController {
  private formFactorRepo: FormFactorRepository;
  private elasticService: ElasticService;
  private readonly CACHE_KEY = "formFactors_all";

  constructor(formFactorRepo: FormFactorRepository) {
    this.formFactorRepo = formFactorRepo;
    this.elasticService = new ElasticService();
  }

  private async getFromCache<T>(key: string): Promise<T | null> {
    if (!redisClient.isReady) return null;
    try {
      const cached = await redisClient.get(key);
      return cached ? (JSON.parse(cached) as T) : null;
    } catch (err: any) {
      console.warn(`[Redis fallback GET] ${key}:`, err.message);
      return null;
    }
  }

  private async setToCache(
    key: string,
    value: unknown,
    ttlSeconds = 3600,
  ): Promise<void> {
    if (!redisClient.isReady) return;
    try {
      await redisClient.setEx(key, ttlSeconds, JSON.stringify(value));
    } catch (err: any) {
      console.warn(`[Redis fallback SET] ${key}:`, err.message);
    }
  }

  private async clearCache(): Promise<void> {
    if (!redisClient.isReady) return;
    try {
      await redisClient.del(this.CACHE_KEY);
      await redisClient.flushDb();
    } catch (err: any) {
      console.warn("[Redis fallback CLEAR]:", err.message);
    }
  }

  getAll = async (req: Request, res: Response) => {
    try {
      const cachedData = await this.getFromCache(this.CACHE_KEY);

      if (cachedData) {
        res.status(200).json(cachedData);
        return;
      }

      const data = await this.formFactorRepo.findAll();

      await this.setToCache(this.CACHE_KEY, data, 3600);

      res.status(200).json(data);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  };

  getById = async (req: Request, res: Response) => {
    try {
      const id = Number(req.params.id);

      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: "Невалідний ID формфактора" });
        return;
      }

      const data = await this.formFactorRepo.findById(id);

      if (!data) {
        res.status(404).json({ error: "Формфактор не знайдено" });
        return;
      }

      res.status(200).json(data);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  };

  create = async (req: Request, res: Response) => {
    try {
      const data = req.body;
      const formFactorName =
        typeof data.form_factor_name === "string"
          ? data.form_factor_name.trim()
          : "";

      if (!formFactorName) {
        res.status(400).json({
          error: "Назва формфактора (form_factor_name) є обов'язковою",
        });
        return;
      }

      const newFormFactor = await this.formFactorRepo.create({
        ...data,
        form_factor_name: formFactorName,
      });

      await this.clearCache();

      res.status(201).json(newFormFactor);
    } catch (error: any) {
      if (error.code === "23505") {
        res.status(409).json({ error: "Такий формфактор вже існує" });
        return;
      }
      if (error.code === "23514") {
        res.status(400).json({ error: "Некоректні дані формфактора" });
        return;
      }
      res.status(500).json({ error: error.message });
    }
  };

  update = async (req: Request, res: Response) => {
    try {
      const id = Number(req.params.id);
      const data = { ...req.body };

      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: "Невалідний ID формфактора" });
        return;
      }

      if (data.form_factor_name !== undefined) {
        const trimmedName =
          typeof data.form_factor_name === "string"
            ? data.form_factor_name.trim()
            : "";
        if (!trimmedName) {
          res
            .status(400)
            .json({ error: "Назва формфактора не може бути порожньою" });
          return;
        }
        data.form_factor_name = trimmedName;
      }

      const existingFormFactor = await this.formFactorRepo.findById(id);

      if (!existingFormFactor) {
        res.status(404).json({ error: "Формфактор не знайдено" });
        return;
      }

      const updatedFormFactor = await this.formFactorRepo.update(id, data);

      if (data.form_factor_name && updatedFormFactor) {
        await this.elasticService.updateFormFactorInElastic(
          id,
          updatedFormFactor.form_factor_name,
        );
      }

      await this.clearCache();

      res.status(200).json(updatedFormFactor);
    } catch (error: any) {
      if (error.code === "23505") {
        res.status(409).json({ error: "Такий формфактор вже існує" });
        return;
      }
      if (error.code === "23514") {
        res.status(400).json({ error: "Некоректні дані формфактора" });
        return;
      }
      res.status(500).json({ error: error.message });
    }
  };

  delete = async (req: Request, res: Response) => {
    try {
      const id = Number(req.params.id);

      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: "Невалідний ID формфактора" });
        return;
      }

      const existingFormFactor = await this.formFactorRepo.findById(id);

      if (!existingFormFactor) {
        res.status(404).json({ error: "Формфактор не знайдено" });
        return;
      }

      const success = await this.formFactorRepo.delete(id);

      if (success) {
        await this.elasticService.deleteByFormFactorId(id);
        await this.clearCache();
      }

      res.status(200).json({ success });
    } catch (error: any) {
      if (error.code === "23503") {
        res.status(409).json({
          error:
            "Неможливо видалити цей формфактор, оскільки до нього прив'язані моделі ОЗП.",
        });
        return;
      }
      res.status(500).json({ error: error.message });
    }
  };
}