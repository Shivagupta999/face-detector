import random
from pathlib import Path
from PIL import Image
import torch
import torch.nn as nn
from torch.utils.data import Dataset, DataLoader
from torchvision import models, transforms

BASE_DIR = Path(__file__).parent
ACNE_DIR = BASE_DIR / "Acne"
SKIN_TYPES_DIR = BASE_DIR / "Oily-Dry-Skin-Types"
MODEL_OUT = BASE_DIR / "app" / "skin_model.pth"

VALID_EXTS = {".jpg", ".jpeg", ".png", ".webp", ".bmp"}
CLASSES = ["Acne", "Clear", "Dry", "Oily"]
MAX_PER_CLASS = 400  # Balanced & fast for laptop CPU
EPOCHS = 6
BATCH_SIZE = 32


def collect_images() -> list[tuple[Path, int]]:
    buckets = {c: [] for c in CLASSES}

    # 1. Collect Acne images
    if ACNE_DIR.exists():
        for p in ACNE_DIR.rglob("*"):
            if p.is_file() and p.suffix.lower() in VALID_EXTS:
                buckets["Acne"].append(p)

    # 2. Collect Normal (Clear), Dry, Oily images from Oily-Dry-Skin-Types
    folder_map = {
        "normal": "Clear",
        "clear": "Clear",
        "dry": "Dry",
        "oily": "Oily",
    }
    if SKIN_TYPES_DIR.exists():
        for p in SKIN_TYPES_DIR.rglob("*"):
            if p.is_file() and p.suffix.lower() in VALID_EXTS:
                cname = folder_map.get(p.parent.name.lower())
                if cname:
                    buckets[cname].append(p)

    print("\nFound raw images per class:")
    samples = []
    random.seed(42)
    for idx, cname in enumerate(CLASSES):
        paths = buckets[cname]
        print(f"  - {cname}: {len(paths)} images")
        if len(paths) == 0:
            raise RuntimeError(f"No images found for class '{cname}'. Check folder structure!")
        random.shuffle(paths)
        chosen = paths[:MAX_PER_CLASS]
        for p in chosen:
            samples.append((p, idx))

    random.shuffle(samples)
    return samples


class SkinDataset(Dataset):
    def __init__(self, samples, transform):
        self.samples = samples
        self.transform = transform

    def __len__(self):
        return len(self.samples)

    def __getitem__(self, i):
        path, label = self.samples[i]
        try:
            img = Image.open(path).convert("RGB")
        except Exception:
            img = Image.new("RGB", (224, 224), (128, 128, 128))
        return self.transform(img), label


def main():
    samples = collect_images()
    split = int(0.8 * len(samples))
    train_samples = samples[:split]
    val_samples = samples[split:]

    train_tf = transforms.Compose([
        transforms.Resize((224, 224)),
        transforms.RandomHorizontalFlip(),
        transforms.ColorJitter(brightness=0.12, contrast=0.12),
        transforms.ToTensor(),
        transforms.Normalize([0.485, 0.456, 0.406], [0.229, 0.224, 0.225]),
    ])
    val_tf = transforms.Compose([
        transforms.Resize((224, 224)),
        transforms.ToTensor(),
        transforms.Normalize([0.485, 0.456, 0.406], [0.229, 0.224, 0.225]),
    ])

    train_loader = DataLoader(SkinDataset(train_samples, train_tf), batch_size=BATCH_SIZE, shuffle=True, num_workers=0)
    val_loader = DataLoader(SkinDataset(val_samples, val_tf), batch_size=BATCH_SIZE, shuffle=False, num_workers=0)

    device = "cuda" if torch.cuda.is_available() else "cpu"
    print(f"\nTraining EfficientNet-B0 on {device.upper()} | Train: {len(train_samples)} | Val: {len(val_samples)}\n")

    model = models.efficientnet_b0(weights=models.EfficientNet_B0_Weights.DEFAULT)
    model.classifier[1] = nn.Linear(model.classifier[1].in_features, len(CLASSES))
    model = model.to(device)

    criterion = nn.CrossEntropyLoss()
    optimizer = torch.optim.AdamW(model.parameters(), lr=2e-4)

    best_val_acc = 0.0
    for epoch in range(EPOCHS):
        model.train()
        total_loss = 0.0
        for batch_idx, (imgs, labels) in enumerate(train_loader, start=1):
            imgs, labels = imgs.to(device), labels.to(device)
            optimizer.zero_grad()
            out = model(imgs)
            loss = criterion(out, labels)
            loss.backward()
            optimizer.step()
            total_loss += loss.item()
            if batch_idx % 15 == 0 or batch_idx == len(train_loader):
                print(f"  Epoch {epoch+1}/{EPOCHS} - Batch {batch_idx}/{len(train_loader)} - Loss: {loss.item():.4f}")

        # Validation accuracy
        model.eval()
        correct = 0
        with torch.no_grad():
            for imgs, labels in val_loader:
                imgs, labels = imgs.to(device), labels.to(device)
                preds = model(imgs).argmax(dim=1)
                correct += (preds == labels).sum().item()

        val_acc = 100.0 * correct / max(1, len(val_samples))
        print(f"--> Epoch {epoch+1} Complete | Avg Loss: {total_loss/len(train_loader):.4f} | Val Acc: {val_acc:.2f}%\n")

        if val_acc >= best_val_acc:
            best_val_acc = val_acc
            torch.save({
                "model_state_dict": model.state_dict(),
                "class_names": CLASSES,
                "val_acc": round(val_acc, 2),
            }, MODEL_OUT)

    print(f"✅ Training Finished! Best Val Acc: {best_val_acc:.2f}%")
    print(f"✅ Model saved to: {MODEL_OUT}")


if __name__ == "__main__":
    main()