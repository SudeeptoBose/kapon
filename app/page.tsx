import Advice from "@/components/Advice";
import Escape from "@/components/Escape";
import Method from "@/components/Method";
import Rooms from "@/components/Rooms";
import Why from "@/components/Why";
import Stage from "@/components/Stage";

export default function Page() {
  return (
    <main>
      <Stage />
      <Why />
      <Rooms />
      <Escape />
      <Advice />
      <Method />
    </main>
  );
}
