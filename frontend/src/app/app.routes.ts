import { Routes } from "@angular/router";
import { OauthPageComponent } from "./pages/oauth-page.component";
import { OperationTestPageComponent } from "./pages/operation-test-page.component";

export const routes: Routes = [
    { path: "", pathMatch: "full", redirectTo: "oauth" },
    { path: "oauth", component: OauthPageComponent },
    { path: "operation-test", component: OperationTestPageComponent },
];
