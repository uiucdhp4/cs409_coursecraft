module.exports = function (app, router) {
    router.get("/plans/current", "../backend/saveUserPlan");
    router.put("/plans/current", "../backend/getUserPlan");
    app.use("/api", router);
};