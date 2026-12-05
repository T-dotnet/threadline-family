import type { Meta, StoryObj } from "@storybook/react-vite";
import { HistoryModalRow } from "../../ui/history-modal-row";
const meta={title:"Components/History modal row",component:HistoryModalRow,args:{label:"Completed tasks (2)",children:"Completed tasks and their original dates appear here."}} satisfies Meta<typeof HistoryModalRow>;
export default meta;type Story=StoryObj<typeof meta>;
export const CompletedTasks:Story={};
export const EarlierGoals:Story={args:{label:"Paused and earlier goals (3)",children:"Previous goals retain their updates and status controls."}};
export const Empty:Story={args:{label:"Paused and earlier goals (0)",children:"No paused or earlier goals yet."}};
