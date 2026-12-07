using DevOpsStore.BuildingBlocks.Messaging;
using DevOpsStore.BuildingBlocks.Messaging.Contracts;
using DevOpsStore.BuildingBlocks.Persistence;
using DevOpsStore.BuildingBlocks.Web;
using Notifications.Application;
using Notifications.Infrastructure;
using Notifications.Infrastructure.Persistence;
using Notifications.Worker.Handlers;

var builder = WebApplication.CreateBuilder(args);

builder.AddServiceDefaults("notification-worker");
builder.Services.AddApplication();
builder.AddInfrastructure();

// RabbitMQ: ConnectionStrings:RabbitMq. One durable queue per event type.
builder.AddRabbitMqMessaging();
// Deployment slot identifies Blue or Green.
// Environment.MachineName distinguishes individual worker containers.
var deploymentSlot = builder.Configuration["DEPLOYMENT_SLOT"] ?? "local";
var consumerTagPrefix = $"{deploymentSlot}-{Environment.MachineName}";

builder.AddEventConsumer<OrderPlacedIntegrationEvent, OrderPlacedHandler>(
    "notifications.order-placed",
    EventNames.OrderPlaced,
    $"{consumerTagPrefix}-notifications.order-placed");

builder.AddEventConsumer<OrderCancelledIntegrationEvent, OrderCancelledHandler>(
    "notifications.order-cancelled",
    EventNames.OrderCancelled,
    $"{consumerTagPrefix}-notifications.order-cancelled");

var app = builder.Build();

// The worker never migrates (the notification API owns the schema); it only checks the schema is current.
if (await app.PrepareDatabaseAsync<NotificationsDbContext>([])) return;

app.UseServiceDefaults();
app.MapServiceDefaults();

app.Run();
