import { MonitorIcon, MoonIcon, SunIcon } from "lucide-react";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import type { ThemeChoice } from "@/lib/theme";

const CHOICES: ReadonlyArray<{
  readonly value: ThemeChoice;
  readonly label: string;
  readonly icon: typeof SunIcon;
}> = [
  { value: "system", label: "Use the system theme", icon: MonitorIcon },
  { value: "light", label: "Use the light theme", icon: SunIcon },
  { value: "dark", label: "Use the dark theme", icon: MoonIcon },
];

const isThemeChoice = (value: unknown): value is ThemeChoice =>
  value === "system" || value === "light" || value === "dark";

type ThemeToggleProps = {
  readonly choice: ThemeChoice;
  readonly onChoose: (choice: ThemeChoice) => void;
};

export function ThemeToggle({ choice, onChoose }: ThemeToggleProps) {
  return (
    <ToggleGroup
      variant="outline"
      size="sm"
      spacing={0}
      value={[choice]}
      onValueChange={(value) => {
        const next: unknown = value[0];
        if (isThemeChoice(next)) {
          onChoose(next);
        }
      }}
      aria-label="Theme"
      className="w-full"
    >
      {CHOICES.map(({ value, label, icon: Icon }) => (
        <ToggleGroupItem
          key={value}
          value={value}
          aria-label={label}
          title={label}
          className="flex-1"
        >
          <Icon />
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}
