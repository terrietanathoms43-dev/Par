import {describe,it,expect} from "vitest";
import {canScan,canResolve,canTransition,trackFormat} from "./domain";
describe("parcel rules",()=>{
 it("blocks invalid and terminal transitions",()=>{expect(canTransition("Registered","Delivered")).toBe(false);expect(canTransition("Delivered","In transit")).toBe(false);expect(canTransition("Returned","Received")).toBe(false)});
 it("accepts normal handoffs and retry",()=>{expect(canTransition("Registered","Received")).toBe(true);expect(canTransition("Out for delivery","Exception")).toBe(true);expect(canTransition("Exception","Out for delivery")).toBe(true)});
 it("keeps support and operations separate",()=>{expect(canScan("support")).toBe(false);expect(canResolve("operations")).toBe(false);expect(canScan("admin")&&canResolve("admin")).toBe(true)});
 it("accepts only tracking identifiers",()=>{expect(trackFormat.test("PQ-DEMO0001")).toBe(true);expect(trackFormat.test("123")).toBe(false)});
});
