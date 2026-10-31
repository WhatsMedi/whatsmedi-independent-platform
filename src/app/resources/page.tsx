import type { Metadata } from "next";
import { FamilyPage } from "@/whatsmedi/website/family-page";
export const metadata:Metadata={title:"Resources & Learning | WhatsMedi™",robots:{index:false,follow:false}};
export default function ResourcesPage(){return <FamilyPage family="resources"/>}
